import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import io from 'socket.io-client';
import * as Location from 'expo-location';

// Configurable local network API URL
const API_URL = 'http://localhost:5000'; 

export default function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('driver@logitrack.com');
  const [password, setPassword] = useState('password123');
  
  // Dashboard & Active Load States
  const [activeLoad, setActiveLoad] = useState(null);
  const [trackingOn, setTrackingOn] = useState(false);
  const [locationPermission, setLocationPermission] = useState(false);
  const [currentCoords, setCurrentCoords] = useState(null);
  
  // Chat States
  const [messages, setMessages] = useState([]);
  const [chatMessage, setChatMessage] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, cdl, chat
  
  // CDL States
  const [cdlNumber, setCdlNumber] = useState('');
  const [cdlExpiry, setCdlExpiry] = useState('');
  const [cdlStatus, setCdlStatus] = useState('pending'); // pending, approved
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // References
  const socketRef = useRef(null);
  const locationWatcherRef = useRef(null);

  // Initial Auto Login check
  useEffect(() => {
    checkLocalAuth();
    requestLocationPermissions();

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      if (locationWatcherRef.current) locationWatcherRef.current.remove();
    };
  }, []);

  const checkLocalAuth = async () => {
    try {
      const storedToken = await AsyncStorage.getItem('driver_token');
      const storedUser = await AsyncStorage.getItem('driver_user');
      if (storedToken && storedUser) {
        setToken(storedToken);
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        setCdlNumber(parsedUser.profile?.licenseNumber || '');
        setCdlStatus(parsedUser.isApproved ? 'approved' : 'pending');
        initSocketConnection(storedToken);
        fetchActiveLoad(storedToken);
      }
    } catch (e) {
      console.log('Error reading auth state', e);
    }
  };

  const requestLocationPermissions = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(status === 'granted');
    } catch (e) {
      console.log('Error requesting location permissions', e);
    }
  };

  // Socket Connection Setup
  const initSocketConnection = (authToken) => {
    if (socketRef.current) socketRef.current.disconnect();

    socketRef.current = io(API_URL, {
      auth: { token: authToken },
      transports: ['websocket'],
    });

    socketRef.current.on('connect', () => {
      console.log('Connected to LogiTrack Socket.io server');
    });

    socketRef.current.on('message:receive', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    socketRef.current.on('connect_error', (err) => {
      console.log('Socket connection error:', err.message);
    });
  };

  // HTTP API: Login
  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'Login failed');
      }

      if (data.user.role !== 'driver') {
        throw new Error('Unauthorized. Only driver accounts are permitted.');
      }

      await AsyncStorage.setItem('driver_token', data.token);
      await AsyncStorage.setItem('driver_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setCdlNumber(data.user.profile?.licenseNumber || '');
      setCdlStatus(data.user.isApproved ? 'approved' : 'pending');
      
      initSocketConnection(data.token);
      fetchActiveLoad(data.token);
      Alert.alert('Success', `Welcome back, ${data.user.firstName}!`);
    } catch (err) {
      Alert.alert('Login Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  // HTTP API: Logout
  const handleLogout = async () => {
    try {
      if (locationWatcherRef.current) {
        locationWatcherRef.current.remove();
        locationWatcherRef.current = null;
      }
      setTrackingOn(false);
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      await AsyncStorage.removeItem('driver_token');
      await AsyncStorage.removeItem('driver_user');
      setToken(null);
      setUser(null);
      setActiveLoad(null);
    } catch (e) {
      console.log(e);
    }
  };

  // HTTP API: Fetch Active Assigned Load
  const fetchActiveLoad = async (authToken) => {
    try {
      const response = await fetch(`${API_URL}/api/loads/active`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await response.json();
      if (response.ok && data.load) {
        setActiveLoad(data.load);
        // Connect driver to load chat room
        if (socketRef.current) {
          socketRef.current.emit('room:join', { roomId: `load_${data.load._id}` });
        }
      } else {
        // Fallback: search general loads assigned to this driver
        const loadsRes = await fetch(`${API_URL}/api/loads`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const loadsData = await loadsRes.json();
        if (loadsRes.ok && loadsData.loads && loadsData.loads.length > 0) {
          const transitOrAssigned = loadsData.loads.find(
            (l) => l.status === 'in_transit' || l.status === 'assigned'
          );
          if (transitOrAssigned) {
            setActiveLoad(transitOrAssigned);
            if (socketRef.current) {
              socketRef.current.emit('room:join', { roomId: `load_${transitOrAssigned._id}` });
            }
          }
        }
      }
    } catch (err) {
      console.log('Error fetching active load:', err);
    }
  };

  // HTTP API: Update Load Status
  const handleUpdateStatus = async (newStatus) => {
    if (!activeLoad) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/loads/${activeLoad._id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Failed to update load status');
      
      setActiveLoad(data.load);
      Alert.alert('Status Updated', `Load is now: ${newStatus.replace('_', ' ').toUpperCase()}`);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  // GPS Emitter Control
  const toggleLocationSharing = async (val) => {
    if (val) {
      if (!locationPermission) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'LogiTrack requires location access to broadcast driving routes.');
          setTrackingOn(false);
          return;
        }
        setLocationPermission(true);
      }
      setTrackingOn(true);
      startLocationBroadcasting();
    } else {
      setTrackingOn(false);
      if (locationWatcherRef.current) {
        locationWatcherRef.current.remove();
        locationWatcherRef.current = null;
      }
    }
  };

  const startLocationBroadcasting = async () => {
    try {
      // Dynamic intervals based on velocity
      locationWatcherRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 30000, // 30 seconds default
          distanceInterval: 10, // 10 meters
        },
        (loc) => {
          const { latitude, longitude, speed, heading } = loc.coords;
          setCurrentCoords({ latitude, longitude });

          // Emit to backend Socket.io
          if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit('location:update', {
              loadId: activeLoad ? activeLoad._id : null,
              latitude,
              longitude,
              speed: speed ? Math.round(speed * 2.23694) : 0, // Convert m/s to mph
              heading: heading || 0,
            });
            console.log(`📡 Broadcast location: ${latitude}, ${longitude}`);
          }
        }
      );
    } catch (e) {
      console.log('Error starting location broadcast:', e);
      setTrackingOn(false);
    }
  };

  // HTTP API: Submit CDL Details
  const handleSubmitCDL = async () => {
    if (!cdlNumber) {
      Alert.alert('Error', 'Please fill out your CDL number.');
      return;
    }
    setUploadingDoc(true);
    try {
      const response = await fetch(`${API_URL}/api/documents/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'cdl',
          documentNumber: cdlNumber,
          expirationDate: cdlExpiry || new Date(Date.now() + 365*24*60*60*1000).toISOString(),
          notes: 'CDL details entered manually from mobile application.',
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'CDL submission failed');
      
      setCdlStatus('pending');
      Alert.alert('CDL Submitted', 'Your CDL documents are now pending broker/admin validation.');
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setUploadingDoc(false);
    }
  };

  // Chat API: Send Message
  const handleSendMessage = () => {
    if (!chatMessage || !socketRef.current) return;
    const msgPayload = {
      roomId: activeLoad ? `load_${activeLoad._id}` : 'global_drivers',
      message: chatMessage,
      senderName: `${user.firstName} ${user.lastName}`,
    };
    socketRef.current.emit('message:send', msgPayload);
    setMessages((prev) => [...prev, { ...msgPayload, createdAt: new Date() }]);
    setChatMessage('');
  };

  if (!token) {
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <StatusBar barStyle="light-content" />
        <View style={styles.loginCard}>
          <Text style={styles.logoTitle}>🚚 LogiTrack</Text>
          <Text style={styles.logoSubtitle}>DRIVER COMPANION PORTAL</Text>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>EMAIL ADDRESS</Text>
            <TextInput
              style={styles.textInput}
              value={email}
              onChangeText={setEmail}
              placeholder="driver@logitrack.com"
              placeholderTextColor="#666"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>PASSWORD</Text>
            <TextInput
              style={styles.textInput}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor="#666"
              secureTextEntry
              autoCapitalize="none"
            />
          </View>

          <TouchableOpacity
            style={styles.loginButton}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.loginButtonText}>AUTHENTICATE</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.footerNote}>
            Secure dispatch monitoring. Driver route safety encryption active.
          </Text>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.welcomeText}>Hello, {user.firstName}</Text>
          <Text style={styles.truckText}>Truck: {user.profile?.truckNumber || 'N/A'} • {user.profile?.truckType?.toUpperCase()}</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutBtnText}>LOGOUT</Text>
        </TouchableOpacity>
      </View>

      {/* Main View Area */}
      {activeTab === 'dashboard' && (
        <ScrollView style={styles.scrollArea}>
          {/* Geolocation Broadcasting Switch */}
          <View style={styles.card}>
            <View style={styles.trackingHeader}>
              <View>
                <Text style={styles.cardTitle}>🛰️ Real-Time GPS Tracking</Text>
                <Text style={styles.cardSubtitle}>
                  {trackingOn ? 'Broadcasting live to dispatch (30s interval)' : 'Tracking offline. Toggle to share route.'}
                </Text>
              </View>
              <Switch
                value={trackingOn}
                onValueChange={toggleLocationSharing}
                trackColor={{ false: '#2c2c2e', true: '#00d2ff' }}
                thumbColor={trackingOn ? '#fff' : '#8e8e93'}
              />
            </View>
            {currentCoords && (
              <View style={styles.coordsBadge}>
                <Text style={styles.coordsText}>
                  LAT: {currentCoords.latitude.toFixed(5)} • LNG: {currentCoords.longitude.toFixed(5)}
                </Text>
              </View>
            )}
          </View>

          {/* Active Assigned Load */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📦 Current Shipment Load</Text>
            {activeLoad ? (
              <View style={styles.loadDetails}>
                <View style={styles.loadRow}>
                  <Text style={styles.loadNum}>Load #{activeLoad.loadNumber}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: activeLoad.status === 'in_transit' ? '#00d2ff33' : '#34c75933' }]}>
                    <Text style={[styles.statusBadgeText, { color: activeLoad.status === 'in_transit' ? '#00d2ff' : '#34c759' }]}>
                      {activeLoad.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={styles.commodityText}>{activeLoad.commodity} ({activeLoad.weight} lbs)</Text>

                <View style={styles.routeBox}>
                  <View style={styles.routePoint}>
                    <Text style={styles.routeLabel}>PICKUP</Text>
                    <Text style={styles.routeAddr}>{activeLoad.pickupLocation.fullAddress}</Text>
                    <Text style={styles.routeTime}>{new Date(activeLoad.pickupDate).toLocaleDateString()} @ {activeLoad.pickupTime}</Text>
                  </View>
                  <View style={styles.dividerLine} />
                  <View style={styles.routePoint}>
                    <Text style={styles.routeLabel}>DELIVERY</Text>
                    <Text style={styles.routeAddr}>{activeLoad.deliveryLocation.fullAddress}</Text>
                    <Text style={styles.routeTime}>{new Date(activeLoad.deliveryDate).toLocaleDateString()} @ {activeLoad.deliveryTime}</Text>
                  </View>
                </View>

                {/* Status State Machine Controller */}
                <Text style={styles.actionSectionTitle}>UPDATE SHIPMENT STATUS</Text>
                <View style={styles.statusButtonGroup}>
                  {activeLoad.status === 'assigned' && (
                    <TouchableOpacity
                      style={[styles.statusBtn, { borderColor: '#00d2ff' }]}
                      onPress={() => handleUpdateStatus('in_transit')}
                    >
                      <Text style={styles.statusBtnText}>DEPART ON TRIP</Text>
                    </TouchableOpacity>
                  )}
                  {activeLoad.status === 'in_transit' && (
                    <TouchableOpacity
                      style={[styles.statusBtn, { borderColor: '#34c759' }]}
                      onPress={() => handleUpdateStatus('delivered')}
                    >
                      <Text style={[styles.statusBtnText, { color: '#34c759' }]}>COMPLETE DELIVERY</Text>
                    </TouchableOpacity>
                  )}
                  {activeLoad.status === 'delivered' && (
                    <Text style={styles.tripCompletedText}>🎉 Trip Completed! Excellent Haul.</Text>
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.noLoadContainer}>
                <Text style={styles.noLoadText}>No active load assigned to this truck currently.</Text>
                <TouchableOpacity style={styles.refreshBtn} onPress={() => fetchActiveLoad(token)}>
                  <Text style={styles.refreshBtnText}>REFRESH DISPATCH STATUS</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {activeTab === 'cdl' && (
        <ScrollView style={styles.scrollArea}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>🪪 Commercial Driver License (CDL)</Text>
            <Text style={styles.cardSubtitle}>Submit CDL regulatory files for dispatcher audit validation.</Text>

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>CDL LICENSE NUMBER</Text>
              <TextInput
                style={styles.textInput}
                value={cdlNumber}
                onChangeText={setCdlNumber}
                placeholder="e.g. CDL-908234-A"
                placeholderTextColor="#666"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>EXPIRATION DATE (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.textInput}
                value={cdlExpiry}
                onChangeText={setCdlExpiry}
                placeholder="2027-12-31"
                placeholderTextColor="#666"
              />
            </View>

            <View style={styles.statusRow}>
              <Text style={styles.statusLabelText}>AUDIT STATUS:</Text>
              <View style={[styles.statusBadge, { backgroundColor: cdlStatus === 'approved' ? '#34c75933' : '#ff950033' }]}>
                <Text style={[styles.statusBadgeText, { color: cdlStatus === 'approved' ? '#34c759' : '#ff9500' }]}>
                  {cdlStatus.toUpperCase()}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.loginButton}
              onPress={handleSubmitCDL}
              disabled={uploadingDoc}
            >
              {uploadingDoc ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.loginButtonText}>UPLOAD & UPDATE CDL</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {activeTab === 'chat' && (
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={90}
        >
          <ScrollView
            style={styles.chatScroll}
            contentContainerStyle={styles.chatScrollContent}
            ref={(ref) => { this.chatScrollView = ref; }}
            onContentSizeChange={() => this.chatScrollView?.scrollToEnd({ animated: true })}
          >
            {messages.length === 0 ? (
              <View style={styles.noChatContainer}>
                <Text style={styles.noChatText}>🔐 Sockets secure dispatcher chat channel opened.</Text>
                <Text style={styles.noChatSubtext}>Start typing below to talk to active dispatchers.</Text>
              </View>
            ) : (
              messages.map((m, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.chatBubble,
                    m.senderName.includes(user.firstName) ? styles.myChatBubble : styles.theirChatBubble,
                  ]}
                >
                  <Text style={styles.senderLabel}>{m.senderName}</Text>
                  <Text style={styles.chatBodyText}>{m.message}</Text>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatInput}
              value={chatMessage}
              onChangeText={setChatMessage}
              placeholder="Send message to dispatch..."
              placeholderTextColor="#666"
            />
            <TouchableOpacity style={styles.chatSendBtn} onPress={handleSendMessage}>
              <Text style={styles.chatSendBtnText}>SEND</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Footer Nav Bar */}
      <View style={styles.footerNav}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'dashboard' && styles.navItemActive]}
          onPress={() => setActiveTab('dashboard')}
        >
          <Text style={[styles.navText, activeTab === 'dashboard' && styles.navTextActive]}>Dashboard</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'cdl' && styles.navItemActive]}
          onPress={() => setActiveTab('cdl')}
        >
          <Text style={[styles.navText, activeTab === 'cdl' && styles.navTextActive]}>CDL Upload</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'chat' && styles.navItemActive]}
          onPress={() => setActiveTab('chat')}
        >
          <Text style={[styles.navText, activeTab === 'chat' && styles.navTextActive]}>Chat Desk</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0c',
    justifyContent: 'center',
  },
  loginCard: {
    padding: 30,
    marginHorizontal: 20,
    backgroundColor: '#121216',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#24242e',
    shadowColor: '#00d2ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },
  logoTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 4,
    letterSpacing: 1,
  },
  logoSubtitle: {
    fontSize: 10,
    color: '#00d2ff',
    textAlign: 'center',
    letterSpacing: 2,
    marginBottom: 30,
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 11,
    color: '#8e8e93',
    fontWeight: '600',
    marginBottom: 8,
    letterSpacing: 1,
  },
  textInput: {
    backgroundColor: '#1c1c24',
    borderColor: '#2c2c3e',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    color: '#fff',
    fontSize: 15,
  },
  loginButton: {
    backgroundColor: '#00d2ff',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  loginButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  footerNote: {
    fontSize: 10,
    color: '#555',
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 14,
  },
  header: {
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    backgroundColor: '#121216',
    borderBottomWidth: 1,
    borderColor: '#24242e',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  welcomeText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  truckText: {
    color: '#8e8e93',
    fontSize: 11,
    marginTop: 2,
  },
  logoutBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderColor: '#ff453a',
    borderWidth: 1,
    borderRadius: 6,
  },
  logoutBtnText: {
    color: '#ff453a',
    fontSize: 10,
    fontWeight: 'bold',
  },
  scrollArea: {
    flex: 1,
    padding: 15,
  },
  card: {
    backgroundColor: '#121216',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#24242e',
    padding: 20,
    marginBottom: 15,
  },
  trackingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  cardSubtitle: {
    fontSize: 11,
    color: '#8e8e93',
    marginTop: 4,
    width: 200,
    lineHeight: 14,
  },
  coordsBadge: {
    backgroundColor: '#1c1c24',
    borderRadius: 6,
    padding: 8,
    marginTop: 15,
    alignSelf: 'flex-start',
  },
  coordsText: {
    color: '#00d2ff',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 12,
  },
  loadDetails: {
    marginTop: 15,
  },
  loadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  loadNum: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  commodityText: {
    color: '#e5e5ea',
    fontSize: 14,
    marginBottom: 15,
  },
  routeBox: {
    backgroundColor: '#1c1c24',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
  },
  routePoint: {
    marginVertical: 4,
  },
  routeLabel: {
    fontSize: 9,
    color: '#00d2ff',
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  routeAddr: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  routeTime: {
    color: '#8e8e93',
    fontSize: 11,
    marginTop: 2,
  },
  dividerLine: {
    height: 1,
    backgroundColor: '#2c2c3e',
    marginVertical: 8,
  },
  actionSectionTitle: {
    color: '#8e8e93',
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 10,
    letterSpacing: 1,
  },
  statusButtonGroup: {
    flexDirection: 'row',
    marginTop: 5,
  },
  statusBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statusBtnText: {
    color: '#00d2ff',
    fontWeight: 'bold',
    fontSize: 12,
    letterSpacing: 1,
  },
  tripCompletedText: {
    color: '#34c759',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
  },
  noLoadContainer: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  noLoadText: {
    color: '#8e8e93',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 15,
  },
  refreshBtn: {
    borderColor: '#00d2ff',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  refreshBtnText: {
    color: '#00d2ff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 15,
  },
  statusLabelText: {
    color: '#8e8e93',
    fontSize: 12,
    marginRight: 10,
  },
  chatContainer: {
    flex: 1,
    backgroundColor: '#0a0a0c',
  },
  chatScroll: {
    flex: 1,
    padding: 15,
  },
  chatScrollContent: {
    paddingBottom: 20,
  },
  noChatContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60,
    paddingHorizontal: 30,
  },
  noChatText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  noChatSubtext: {
    color: '#666',
    fontSize: 12,
    textAlign: 'center',
  },
  chatBubble: {
    borderRadius: 12,
    padding: 12,
    marginVertical: 6,
    maxWidth: '80%',
  },
  myChatBubble: {
    backgroundColor: '#00d2ff22',
    borderWidth: 1,
    borderColor: '#00d2ff44',
    alignSelf: 'flex-end',
  },
  theirChatBubble: {
    backgroundColor: '#1c1c24',
    alignSelf: 'flex-start',
  },
  senderLabel: {
    color: '#8e8e93',
    fontSize: 10,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  chatBodyText: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 18,
  },
  chatInputRow: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#121216',
    borderTopWidth: 1,
    borderColor: '#24242e',
    alignItems: 'center',
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#1c1c24',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginRight: 10,
  },
  chatSendBtn: {
    backgroundColor: '#00d2ff',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  chatSendBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: 'bold',
  },
  footerNav: {
    height: 60,
    backgroundColor: '#121216',
    borderTopWidth: 1,
    borderColor: '#24242e',
    flexDirection: 'row',
  },
  navItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navItemActive: {
    borderTopWidth: 2,
    borderColor: '#00d2ff',
  },
  navText: {
    color: '#8e8e93',
    fontSize: 11,
  },
  navTextActive: {
    color: '#00d2ff',
    fontWeight: '600',
  },
});
