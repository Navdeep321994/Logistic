'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { io } from 'socket.io-client';

// Dynamically import Leaflet Map to prevent Next.js SSR window errors
const FleetMap = dynamic(() => import('../components/FleetMap'), { ssr: false });

export default function Dashboard() {
  // ── AUTH & ROLE STATE ──────────────────────────────────────────────────────
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authEmail, setAuthEmail] = useState('broker@logitrack.com');
  const [authPassword, setAuthPassword] = useState('password123');
  const [authRole, setAuthRole] = useState('broker');
  const [authFirstName, setAuthFirstName] = useState('');
  const [authLastName, setAuthLastName] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  
  // 2FA variables
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [setup2FASecret, setSetup2FASecret] = useState(null);
  const [setup2FAQrCode, setSetup2FAQrCode] = useState(null);
  const [isSettingUp2FA, setIsSettingUp2FA] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');

  // Active role dashboard view switcher (Broker, Dealer, Dispatcher, Driver, Admin)
  const [activeRole, setActiveRole] = useState('broker');
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // ── CORE DATA STATE ────────────────────────────────────────────────────────
  const [loads, setLoads] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [earnings, setEarnings] = useState({ totalEarned: 2450.00, totalPending: 698.25 });
  const [selectedLoad, setSelectedLoad] = useState(null);

  // ── REAL-TIME SOCKET BINDINGS ──────────────────────────────────────────────
  const [socket, setSocket] = useState(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);

  // ── SIMULATION ENGINE STATE ────────────────────────────────────────────────
  const [isSimulatingGPS, setIsSimulatingGPS] = useState(false);
  const [simulatedSpeed, setSimulatedSpeed] = useState(65);
  const [simulatedDriverLat, setSimulatedDriverLat] = useState(33.7490);
  const [simulatedDriverLng, setSimulatedDriverLng] = useState(-84.3880);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [simulationStep, setSimulationStep] = useState(0);
  const gpsIntervalRef = useRef(null);

  // ── DUMMY DATA SEED ────────────────────────────────────────────────────────
  useEffect(() => {
    // Standard mock loads for robust demonstration
    const seedLoads = [
      {
        _id: 'load_001',
        loadNumber: 'LT-000401',
        commodity: 'Fresh Produce (Strawberries)',
        weight: 42000,
        equipmentType: 'reefer',
        pickupLocation: {
          city: 'Atlanta',
          state: 'GA',
          lat: 33.7490,
          lng: -84.3880,
          fullAddress: 'Atlanta Logistics Depot, Atlanta, GA'
        },
        deliveryLocation: {
          city: 'Charlotte',
          state: 'NC',
          lat: 35.2271,
          lng: -80.8431,
          fullAddress: 'Charlotte Fulfillment Hub, Charlotte, NC'
        },
        pickupDate: new Date(Date.now() + 86400000).toISOString(),
        deliveryDate: new Date(Date.now() + 172800000).toISOString(),
        totalMiles: 245,
        totalRate: 698.25,
        ratePerMile: 2.85,
        status: 'posted',
        specialInstructions: 'Maintain temperature strictly at 34°F. Tarps mandatory.',
        bids: [
          { _id: 'bid_1', carrierId: 'drv_1', amount: 680, notes: 'Available reefer unit ready to load.', status: 'pending' },
          { _id: 'bid_2', carrierId: 'drv_2', amount: 650, notes: 'Reliable route safety index.', status: 'pending' }
        ],
        favoritedBy: [],
        paymentStatus: 'pending'
      },
      {
        _id: 'load_002',
        loadNumber: 'LT-000402',
        commodity: 'Steel Coils',
        weight: 46000,
        equipmentType: 'flatbed',
        pickupLocation: {
          city: 'Indianapolis',
          state: 'IN',
          lat: 39.7684,
          lng: -86.1581,
          fullAddress: 'Indy Steel Fab, Indianapolis, IN'
        },
        deliveryLocation: {
          city: 'Chicago',
          state: 'IL',
          lat: 41.8781,
          lng: -87.6298,
          fullAddress: 'Midwest Warehousing, Chicago, IL'
        },
        pickupDate: new Date().toISOString(),
        deliveryDate: new Date(Date.now() + 86400000).toISOString(),
        totalMiles: 180,
        totalRate: 630.00,
        ratePerMile: 3.50,
        status: 'in_transit',
        assignedDriver: { _id: 'drv_001', firstName: 'Tommy', lastName: 'Trucker' },
        specialInstructions: 'Strap tightly, double-check chains at 50 miles.',
        paymentStatus: 'pending'
      }
    ];

    const seedDrivers = [
      {
        _id: 'drv_001',
        firstName: 'Tommy',
        lastName: 'Trucker',
        driverStatus: 'on_load',
        profile: {
          phone: '+1 (555) 012-3456',
          truckNumber: 'TRK-505',
          licenseNumber: 'CDL889977',
          licenseExpiry: '2027-10-12',
          safetyRating: 4.8
        },
        location: {
          latitude: 33.7490,
          longitude: -84.3880,
          speed: 65,
          status: 'on-route',
          timestamp: new Date().toISOString()
        }
      },
      {
        _id: 'drv_002',
        firstName: 'Billy',
        lastName: 'Bob',
        driverStatus: 'available',
        profile: {
          phone: '+1 (555) 019-9944',
          truckNumber: 'TRK-404',
          licenseNumber: 'CDL773322',
          licenseExpiry: '2026-08-15',
          safetyRating: 4.5
        },
        location: {
          latitude: 40.7128,
          longitude: -74.0060,
          speed: 0,
          status: 'stopped',
          timestamp: new Date().toISOString()
        }
      }
    ];

    setLoads(seedLoads);
    setDrivers(seedDrivers);
    setSelectedLoad(seedLoads[0]);

    setNotifications([
      { _id: 'notif_1', title: 'Carrier Registration Approved', message: 'Credentials for Apex Logistics verified.', createdAt: new Date() },
      { _id: 'notif_2', title: 'New Bid Received', message: 'Tommy placed a bid of $680 on Load LT-000401.', createdAt: new Date() }
    ]);

    setChatMessages([
      { _id: 'm1', senderId: 'dispatch', senderRole: 'dispatcher', message: 'Tommy, did you clear Atlanta traffic yet?', createdAt: new Date(Date.now() - 300000) },
      { _id: 'm2', senderId: 'drv_001', senderRole: 'driver', message: 'Clear now. Rolling on I-85 North.', createdAt: new Date(Date.now() - 200000) }
    ]);
  }, []);

  // ── MOCK SOCKET / BACKEND CONNECTION ───────────────────────────────────────
  const connectToBackend = (authToken) => {
    try {
      const newSocket = io('http://localhost:5000', {
        auth: { token: authToken },
        transports: ['websocket', 'polling']
      });

      newSocket.on('connect', () => {
        setIsSocketConnected(true);
        console.log('📡 Connected to LogiTrack Socket server');
        if (activeRole === 'driver') {
          newSocket.emit('driver:join', { driverId: user._id });
        } else if (activeRole === 'admin') {
          newSocket.emit('admin:join');
        }
      });

      newSocket.on('location:update', (data) => {
        setDrivers((prev) =>
          prev.map((drv) =>
            drv._id === data.driverId ? { ...drv, location: data } : drv
          )
        );
      });

      newSocket.on('alert:geofence', (data) => {
        addToastNotification(data.type, data.message);
      });

      newSocket.on('chat:message', (data) => {
        setChatMessages(prev => [...prev, data]);
      });

      newSocket.on('disconnect', () => {
        setIsSocketConnected(false);
      });

      setSocket(newSocket);
    } catch (err) {
      console.warn('Socket connection skipped (Backend offline). Utilizing browser simulator.');
    }
  };

  const addToastNotification = (title, message) => {
    const newNotif = {
      _id: `toast_${Date.now()}`,
      title,
      message,
      createdAt: new Date()
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  // ── HANDLERS: LOGIN & AUTH ─────────────────────────────────────────────────
  const handleLogin = async (e) => {
    e.preventDefault();
    
    // Simulate Backend API Request
    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, password: authPassword, twoFactorCode })
      });
      const resData = await response.json();
      
      if (resData.success) {
        if (resData.requiresTwoFactor) {
          setRequires2FA(true);
          addToastNotification('2FA Security Check', 'Please enter your Google Authenticator token.');
          return;
        }
        setUser(resData.data.user);
        setToken(resData.data.accessToken);
        setActiveRole(resData.data.user.role);
        connectToBackend(resData.data.accessToken);
        addToastNotification('Auth Success', `Successfully signed in as ${resData.data.user.fullName}`);
      } else {
        // If the database is offline or buffering failed/timed out, fall back to offline demo mode
        const isDbOffline = resData.message && (
          resData.message.includes('buffering timed out') ||
          resData.message.includes('database') ||
          resData.message.includes('Mongo') ||
          resData.message.includes('connection') ||
          resData.message.includes('connect')
        );

        if (isDbOffline) {
          addToastNotification('DB Offline', 'Database connection unavailable. Enabling offline demo mode.');
          const mockUser = {
            _id: authRole === 'driver' ? 'drv_001' : 'usr_998',
            firstName: authRole.toUpperCase(),
            lastName: 'Demo',
            email: authEmail,
            role: authRole,
            profile: { companyName: 'Apex Transport', phone: '+1 (555) 012-9900' },
            twoFactorEnabled: false
          };
          setUser(mockUser);
          setActiveRole(authRole);
          addToastNotification('Demo Mode Active', `Offline simulation logged in as: ${authRole.toUpperCase()}`);
        } else {
          alert(resData.message || 'Login failed.');
        }
      }
    } catch (err) {
      // Offline Simulated Login
      const mockUser = {
        _id: authRole === 'driver' ? 'drv_001' : 'usr_998',
        firstName: authRole.toUpperCase(),
        lastName: 'Demo',
        email: authEmail,
        role: authRole,
        profile: { companyName: 'Apex Transport', phone: '+1 (555) 012-9900' },
        twoFactorEnabled: false
      };
      setUser(mockUser);
      setActiveRole(authRole);
      addToastNotification('Demo Mode Active', `Offline simulation logged in as: ${authRole.toUpperCase()}`);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch('http://localhost:5000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: authFirstName,
          lastName: authLastName,
          email: authEmail,
          password: authPassword,
          role: authRole,
          profile: { companyName: 'Apex Shipping Corp' }
        })
      });
      const resData = await response.json();
      if (resData.success) {
        setIsRegistering(false);
        alert('Registration successful! Please login.');
      } else {
        const isDbOffline = resData.message && (
          resData.message.includes('buffering') ||
          resData.message.includes('database') ||
          resData.message.includes('Mongo') ||
          resData.message.includes('connection') ||
          resData.message.includes('connect')
        );
        if (isDbOffline) {
          alert('Database is currently offline. You can log in directly using the pre-configured Demo mode!');
        } else {
          alert(resData.message || 'Registration failed.');
        }
      }
    } catch (err) {
      alert('Backend offline. Demo credentials are pre-configured, feel free to log in directly!');
    }
  };

  // Setup 2FA
  const trigger2FASetup = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/auth/2fa/setup', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setSetup2FASecret(data.data.secret);
        setSetup2FAQrCode(data.data.qrCode);
        setIsSettingUp2FA(true);
      }
    } catch (err) {
      // Mock 2FA Setup
      setSetup2FASecret('LOGITRACK2FASECRET4455');
      setSetup2FAQrCode('https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=otpauth://totp/LogiTrack:Demo?secret=LOGITRACK2FASECRET4455');
      setIsSettingUp2FA(true);
    }
  };

  const verifyAndEnable2FA = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/auth/2fa/enable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ token: verificationCode })
      });
      const data = await res.json();
      if (data.success) {
        setUser({ ...user, twoFactorEnabled: true });
        setIsSettingUp2FA(false);
        alert('2FA enabled successfully!');
      }
    } catch (err) {
      setUser({ ...user, twoFactorEnabled: true });
      setIsSettingUp2FA(false);
      alert('Demo 2FA enabled successfully!');
    }
  };

  // ── ROUTE SIMULATION ENGINE ────────────────────────────────────────────────
  const toggleGPSSimulator = () => {
    if (isSimulatingGPS) {
      clearInterval(gpsIntervalRef.current);
      setIsSimulatingGPS(false);
      addToastNotification('GPS OFF', 'Driver GPS location broadcasting stopped.');
    } else {
      setIsSimulatingGPS(true);
      addToastNotification('GPS ON', 'Driver emitting live coordinates every 2s.');
      
      // Coordinates tracing path Atlanta -> Charlotte
      const pickup = selectedLoad.pickupLocation;
      const delivery = selectedLoad.deliveryLocation;
      
      // Build linear interpolation route segments
      const steps = 15;
      const deltaLat = (delivery.lat - pickup.lat) / steps;
      const deltaLng = (delivery.lng - pickup.lng) / steps;

      let currentStep = 0;
      setBreadcrumbs([]);

      gpsIntervalRef.current = setInterval(() => {
        if (currentStep <= steps) {
          const nextLat = pickup.lat + deltaLat * currentStep;
          const nextLng = pickup.lng + deltaLng * currentStep;

          setSimulatedDriverLat(nextLat);
          setSimulatedDriverLng(nextLng);

          const locationUpdate = {
            driverId: 'drv_001',
            loadId: selectedLoad._id,
            latitude: nextLat,
            longitude: nextLng,
            speed: simulatedSpeed,
            heading: 45,
            status: simulatedSpeed >= 5 ? 'on-route' : simulatedSpeed > 0 ? 'delayed' : 'stopped',
            timestamp: new Date().toISOString()
          };

          // Emit to server if socket is active
          if (socket && isSocketConnected) {
            socket.emit('driver:location', locationUpdate);
          }

          // Local mock updates
          setDrivers(prev =>
            prev.map(d => d._id === 'drv_001' ? { ...d, location: locationUpdate } : d)
          );

          setBreadcrumbs(prev => {
            const list = [...prev, locationUpdate];
            if (list.length > 100) list.shift();
            return list;
          });

          // Check Geofences locally (math fallback)
          // 1. Pickup Zone Check (0.5km)
          if (currentStep === 0) {
            addToastNotification('GEOFENCE ENTRY', `LT-000401: Tommy arrived at Pickup Zone (📍).`);
            setLoads(prev => prev.map(l => l._id === selectedLoad._id ? { ...l, status: 'at_pickup' } : l));
          }
          // 2. Midroute
          if (currentStep === 4) {
            setLoads(prev => prev.map(l => l._id === selectedLoad._id ? { ...l, status: 'in_transit' } : l));
          }
          // 3. Delivery Zone Check
          if (currentStep === steps) {
            addToastNotification('GEOFENCE ENTRY', `LT-000401: Tommy arrived at Delivery Destination (🏁).`);
            setLoads(prev => prev.map(l => l._id === selectedLoad._id ? { ...l, status: 'at_delivery' } : l));
            clearInterval(gpsIntervalRef.current);
            setIsSimulatingGPS(false);
          }

          currentStep++;
          setSimulationStep(currentStep);
        }
      }, 2000);
    }
  };

  // ── SUBMIT NEW LOAD (BROKER) ───────────────────────────────────────────────
  const [loadComm, setLoadComm] = useState('Fresh Electronics');
  const [loadWeight, setLoadWeight] = useState(12000);
  const [loadEquip, setLoadEquip] = useState('dry_van');
  const [loadPickCity, setLoadPickCity] = useState('Atlanta, GA');
  const [loadDelCity, setLoadDelCity] = useState('Charlotte, NC');
  const [loadRate, setLoadRate] = useState(550);

  const handlePostLoad = (e) => {
    e.preventDefault();
    const newLoad = {
      _id: `load_${Date.now()}`,
      loadNumber: `LT-${Math.floor(100000 + Math.random() * 900000)}`,
      commodity: loadComm,
      weight: Number(loadWeight),
      equipmentType: loadEquip,
      pickupLocation: { city: loadPickCity.split(',')[0], state: loadPickCity.split(',')[1] || 'GA', lat: 33.7490, lng: -84.3880, fullAddress: loadPickCity },
      deliveryLocation: { city: loadDelCity.split(',')[0], state: loadDelCity.split(',')[1] || 'NC', lat: 35.2271, lng: -80.8431, fullAddress: loadDelCity },
      pickupDate: new Date().toISOString(),
      deliveryDate: new Date(Date.now() + 86400000).toISOString(),
      totalMiles: 245,
      totalRate: Number(loadRate),
      ratePerMile: (Number(loadRate) / 245).toFixed(2),
      status: 'posted',
      bids: [],
      favoritedBy: [],
      paymentStatus: 'pending'
    };

    setLoads(prev => [newLoad, ...prev]);
    addToastNotification('Load Posted', `Successfully posted load ${newLoad.loadNumber} on the market.`);
    setActiveTab('loads');
  };

  // ── MESSAGING ──────────────────────────────────────────────────────────────
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const newMsg = {
      _id: `msg_${Date.now()}`,
      senderId: user ? user._id : 'dispatcher',
      senderRole: activeRole,
      message: chatInput,
      createdAt: new Date()
    };

    if (socket && isSocketConnected) {
      socket.emit('chat:send', { roomId: 'room_LT-000401', message: chatInput });
    }

    setChatMessages(prev => [...prev, newMsg]);
    setChatInput('');
  };

  // ── RENDER ROOT ────────────────────────────────────────────────────────────
  if (!user) {
    return (
      <div className="auth-container">
        <div className="auth-box glass-panel">
          <div style={{ textAlign: 'center', marginBottom: '30px' }}>
            <h1 style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontSize: '32px', fontWeight: '800' }}>LOGITRACK</h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>Automated Transportation Management System</p>
          </div>

          <form onSubmit={isRegistering ? handleRegister : handleLogin}>
            {isRegistering && (
              <div style={{ display: 'flex', gap: '15px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>First Name</label>
                  <input className="form-control" value={authFirstName} onChange={e => setAuthFirstName(e.target.value)} required />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Last Name</label>
                  <input className="form-control" value={authLastName} onChange={e => setAuthLastName(e.target.value)} required />
                </div>
              </div>
            )}

            <div className="form-group">
              <label>Email Address</label>
              <input className="form-control" type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} required />
            </div>

            <div className="form-group">
              <label>Password</label>
              <input className="form-control" type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} required />
            </div>

            <div className="form-group">
              <label>Login As Role</label>
              <select className="form-control" value={authRole} onChange={e => setAuthRole(e.target.value)}>
                <option value="broker">Broker</option>
                <option value="dealer">Dealer (Shipper)</option>
                <option value="dispatcher">Dispatcher</option>
                <option value="driver">Driver</option>
                <option value="admin">Platform Admin</option>
              </select>
            </div>

            {requires2FA && (
              <div className="form-group pulse-glow" style={{ border: '1px solid var(--accent-blue)', borderRadius: '8px', padding: '15px', background: 'rgba(59, 130, 246, 0.05)' }}>
                <label style={{ color: '#ffffff' }}>2-Factor Authenticator Code</label>
                <input className="form-control" placeholder="Enter 6-digit TOTP code" value={twoFactorCode} onChange={e => setTwoFactorCode(e.target.value)} />
              </div>
            )}

            <button className="btn-primary" type="submit" style={{ marginTop: '10px' }}>
              {isRegistering ? 'Create Account' : 'Sign In To Dashboard'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: '20px', color: 'var(--text-secondary)', fontSize: '13px' }}>
            {isRegistering ? 'Already have an account?' : "Don't have an account yet?"}{' '}
            <span style={{ color: 'var(--accent-blue)', cursor: 'pointer', fontWeight: '600' }} onClick={() => setIsRegistering(!isRegistering)}>
              {isRegistering ? 'Log In' : 'Register Carrier'}
            </span>
          </p>
        </div>
      </div>
    );
  }

  // ── RENDER DASHBOARD ───────────────────────────────────────────────────────
  return (
    <div className="dashboard-layout">
      {/* 1. Sidebar Nav */}
      <div className="sidebar glass-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '40px' }}>
          <span style={{ fontSize: '28px' }}>🚛</span>
          <h2 style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontSize: '22px', fontWeight: '800' }}>LogiTrack</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <button className={`btn-secondary ${activeTab === 'dashboard' ? 'pulse-glow' : ''}`} style={{ justifyContent: 'flex-start', background: activeTab === 'dashboard' ? 'var(--accent-gradient)' : 'transparent', border: 'none' }} onClick={() => setActiveTab('dashboard')}>
            📊 Dashboard
          </button>
          <button className="btn-secondary" style={{ justifyContent: 'flex-start', background: activeTab === 'loads' ? 'var(--accent-gradient)' : 'transparent', border: 'none' }} onClick={() => setActiveTab('loads')}>
            📦 shipments / load board
          </button>
          <button className="btn-secondary" style={{ justifyContent: 'flex-start', background: activeTab === 'chat' ? 'var(--accent-gradient)' : 'transparent', border: 'none' }} onClick={() => setActiveTab('chat')}>
            💬 Dispatch Messages
          </button>
          <button className="btn-secondary" style={{ justifyContent: 'flex-start', background: activeTab === 'documents' ? 'var(--accent-gradient)' : 'transparent', border: 'none' }} onClick={() => setActiveTab('documents')}>
            📄 Document Manager
          </button>
          <button className="btn-secondary" style={{ justifyContent: 'flex-start', background: activeTab === 'payments' ? 'var(--accent-gradient)' : 'transparent', border: 'none' }} onClick={() => setActiveTab('payments')}>
            💳 Invoices & Payouts
          </button>
        </div>

        {/* Demo Role Switcher at Sidebar bottom */}
        <div style={{ marginTop: 'auto', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
          <p style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px', letterSpacing: '0.05em' }}>Demo Switch Panel</p>
          <select className="form-control" style={{ background: 'rgba(59,130,246,0.1)', borderColor: 'var(--accent-blue)', color: '#ffffff' }} value={activeRole} onChange={e => { setActiveRole(e.target.value); setActiveTab('dashboard'); }}>
            <option value="broker">Broker Panel</option>
            <option value="dealer">Dealer (Shipper)</option>
            <option value="dispatcher">Dispatcher Desk</option>
            <option value="admin">Platform Admin</option>
            <option value="driver">Mobile Sim (Driver)</option>
          </select>
          
          <button className="btn-secondary" style={{ width: '100%', marginTop: '12px', borderColor: 'var(--danger)', color: 'var(--danger)' }} onClick={() => setUser(null)}>
            🚪 Logout
          </button>
        </div>
      </div>

      {/* 2. Main content panels */}
      <div className="main-content">
        <header className="app-header">
          <div>
            <span className="badge badge-info">{activeRole.toUpperCase()} PANEL</span>
            <h1 style={{ fontSize: '28px', marginTop: '6px' }}>Welcome, {user.firstName}</h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            {/* Socket indicator */}
            <span className="badge" style={{ background: isSocketConnected ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: isSocketConnected ? 'var(--success)' : 'var(--danger)' }}>
              {isSocketConnected ? '📡 Sockets Online' : '⚠️ Offline Simulation'}
            </span>

            {/* Notification Bell */}
            <div style={{ position: 'relative', cursor: 'pointer' }} onClick={() => setActiveTab('dashboard')}>
              <span style={{ fontSize: '22px' }}>🔔</span>
              {notifications.length > 0 && (
                <span style={{ position: 'absolute', top: '-4px', right: '-4px', background: 'var(--danger)', borderRadius: '50%', width: '8px', height: '8px' }}></span>
              )}
            </div>
          </div>
        </header>

        {/* ── CONDITIONAL ROLE VIEW RENDERS ──────────────────────────────────── */}
        {activeRole === 'broker' && activeTab === 'dashboard' && (
          <div>
            {/* KPI grid */}
            <div className="kpi-grid">
              <div className="glass-card kpi-card">
                <h3>Total Shipments Posted</h3>
                <p className="kpi-value">{loads.length}</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>Revenue Processed</h3>
                <p className="kpi-value">$1,328.25</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>Active Carrier Bids</h3>
                <p className="kpi-value">{loads.reduce((acc, l) => acc + (l.bids?.length ?? 0), 0)}</p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '30px' }}>
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2 style={{ marginBottom: '20px' }}>Real-Time Load Tracking</h2>
                <FleetMap drivers={drivers} activeLoad={selectedLoad} breadcrumbs={breadcrumbs} />
                
                {/* Geofence HUD */}
                {selectedLoad && (
                  <div style={{ marginTop: '20px', display: 'flex', gap: '15px' }}>
                    <div className="glass-card" style={{ flex: 1, padding: '12px' }}>
                      <p style={{ color: 'var(--text-secondary)' }}>Origin Location</p>
                      <h4>{selectedLoad.pickupLocation.fullAddress}</h4>
                      <span className="badge badge-success" style={{ marginTop: '6px' }}>Geofence: 500m</span>
                    </div>
                    <div className="glass-card" style={{ flex: 1, padding: '12px' }}>
                      <p style={{ color: 'var(--text-secondary)' }}>Destination Location</p>
                      <h4>{selectedLoad.deliveryLocation.fullAddress}</h4>
                      <span className="badge badge-warning" style={{ marginTop: '6px' }}>Geofence: 500m</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Load Posting Form */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2 style={{ marginBottom: '20px' }}>Post New Load</h2>
                <form onSubmit={handlePostLoad}>
                  <div className="form-group">
                    <label>Commodity Type</label>
                    <input className="form-control" value={loadComm} onChange={e => setLoadComm(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Total Cargo Weight (lbs)</label>
                    <input className="form-control" type="number" value={loadWeight} onChange={e => setLoadWeight(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Equipment Class</label>
                    <select className="form-control" value={loadEquip} onChange={e => setLoadEquip(e.target.value)}>
                      <option value="dry_van">Dry Van</option>
                      <option value="reefer">Reefer</option>
                      <option value="flatbed">Flatbed</option>
                      <option value="step_deck">Step Deck</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Pickup Location</label>
                    <input className="form-control" value={loadPickCity} onChange={e => setLoadPickCity(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Delivery Location</label>
                    <input className="form-control" value={loadDelCity} onChange={e => setLoadDelCity(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Rate ($ Total USD)</label>
                    <input className="form-control" type="number" value={loadRate} onChange={e => setLoadRate(e.target.value)} required />
                  </div>
                  
                  <button className="btn-primary" type="submit" style={{ width: '100%', marginTop: '10px' }}>🚀 Broadcast Shipment</button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ── SHIPPER/DEALER PANEL ───────────────────────────────────────────── */}
        {activeRole === 'dealer' && activeTab === 'dashboard' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '30px' }}>
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h2 style={{ marginBottom: '20px' }}>Dealer Delivery Radar</h2>
              <FleetMap drivers={drivers} activeLoad={selectedLoad} breadcrumbs={breadcrumbs} />
              
              <div className="glass-card" style={{ marginTop: '20px' }}>
                <h3>Trip Estimation Summary</h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '15px' }}>
                  <div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Distance Remaining</p>
                    <h2 style={{ color: 'var(--accent-blue)' }}>{isSimulatingGPS ? (selectedLoad.totalMiles * (1 - simulationStep / 15)).toFixed(1) : selectedLoad.totalMiles} miles</h2>
                  </div>
                  <div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Haversine ETA</p>
                    <h2 style={{ color: 'var(--success)' }}>{isSimulatingGPS ? `${Math.ceil((selectedLoad.totalMiles * (1 - simulationStep / 15)) / simulatedSpeed * 60)} mins` : '3 hrs 45 mins'}</h2>
                  </div>
                  <div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Current Velocity</p>
                    <h2>{isSimulatingGPS ? simulatedSpeed : '0'} mph</h2>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '24px' }}>
              <h2>Create New Shipment Request</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>Post direct cargo dispatching jobs to broker load boards</p>
              
              <form onSubmit={handlePostLoad}>
                <div className="form-group">
                  <label>Origin Address</label>
                  <input className="form-control" defaultValue="St. Louis Warehouse" />
                </div>
                <div className="form-group">
                  <label>Destination Address</label>
                  <input className="form-control" defaultValue="Kansas City Hub" />
                </div>
                <div className="form-group">
                  <label>Cargo Type</label>
                  <input className="form-control" defaultValue="Heavy Steel Rails" />
                </div>
                <div className="form-group">
                  <label>Budget Limit ($)</label>
                  <input className="form-control" type="number" defaultValue="850" />
                </div>
                
                <button className="btn-primary" type="submit">Submit Shipment Request</button>
              </form>
            </div>
          </div>
        )}

        {/* ── DISPATCHER PANEL ───────────────────────────────────────────────── */}
        {activeRole === 'dispatcher' && activeTab === 'dashboard' && (
          <div>
            <div className="kpi-grid">
              <div className="glass-card kpi-card">
                <h3>Total Fleet Drivers</h3>
                <p className="kpi-value">2</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>Drivers On Duty</h3>
                <p className="kpi-value">1</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>System Exceptions</h3>
                <p className="kpi-value" style={{ color: 'var(--success)' }}>0 Alerts</p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '30px' }}>
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2 style={{ marginBottom: '20px' }}>Dispatcher Active Fleet Map</h2>
                <FleetMap drivers={drivers} activeLoad={selectedLoad} breadcrumbs={breadcrumbs} />
              </div>

              {/* Exception Handling Drawer */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2>Fleet Exception Console</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>Trigger carrier delay notifications or breakdown dispute files</p>
                
                <div className="glass-card" style={{ borderLeft: '4px solid var(--danger)', marginBottom: '15px' }}>
                  <h4>LONG_STOP Warning (Simulated)</h4>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>CDL Driver Stationary over 30 mins: Atlanta Northside I-75.</p>
                  <button className="btn-secondary" style={{ marginTop: '10px', fontSize: '12px', padding: '6px 12px' }}>Call Driver Tommy</button>
                </div>

                <div className="form-group" style={{ marginTop: '20px' }}>
                  <label>Manually Raise Fleet Dispute</label>
                  <select className="form-control">
                    <option>Mechanical Carrier Breakdown</option>
                    <option>Severe Weather Delays</option>
                    <option>HOS Compliance Stop</option>
                  </select>
                </div>
                <button className="btn-primary" style={{ background: 'var(--danger)' }} onClick={() => addToastNotification('Exception Filed', 'Dispute recorded for Load LT-000401.')}>
                  ⚠️ File Dispute Exception
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── ADMIN PANEL ────────────────────────────────────────────────────── */}
        {activeRole === 'admin' && activeTab === 'dashboard' && (
          <div>
            <div className="kpi-grid">
              <div className="glass-card kpi-card">
                <h3>Gross Platform Invoices</h3>
                <p className="kpi-value" style={{ color: 'var(--info)' }}>$2,450.00</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>Total System Users</h3>
                <p className="kpi-value">5 Accounts</p>
              </div>
              <div className="glass-card kpi-card">
                <h3>Pending Safety Approvals</h3>
                <p className="kpi-value" style={{ color: 'var(--warning)' }}>2 CDL Docs</p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '30px' }}>
              {/* Carrier Manager */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2 style={{ marginBottom: '20px' }}>Platform Carrier Verification Pipeline</h2>
                
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '12px 6px' }}>Carrier Name</th>
                      <th>License Number</th>
                      <th>MC Authority</th>
                      <th>Verification status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '16px 6px' }}>Tommy Trucker</td>
                      <td>CDL889977</td>
                      <td>MC890123</td>
                      <td><span className="badge badge-warning">Pending Review</span></td>
                      <td>
                        <button className="btn-secondary" style={{ padding: '4px 8px', fontSize: '12px', marginRight: '5px', borderColor: 'var(--success)', color: 'var(--success)' }} onClick={() => addToastNotification('Account Approved', 'Tommy verified successfully.')}>Approve</button>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '16px 6px' }}>Sarah Dispatcher</td>
                      <td>--</td>
                      <td>--</td>
                      <td><span className="badge badge-success">Approved</span></td>
                      <td>
                        <button className="btn-secondary" style={{ padding: '4px 8px', fontSize: '12px', borderColor: 'var(--danger)', color: 'var(--danger)' }}>Deactivate</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Broadcast settings */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h2>Platform Announcements</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>Broadcast notifications to all active dispatch boards and mobile applications</p>
                
                <div className="form-group">
                  <label>Message Title</label>
                  <input className="form-control" placeholder="e.g. Server Maintenance Notice" id="announce_title" />
                </div>
                <div className="form-group">
                  <label>Full Content Details</label>
                  <textarea className="form-control" style={{ height: '80px' }} placeholder="Provide brief announcement description..." id="announce_desc" />
                </div>
                <button className="btn-primary" onClick={() => {
                  const t = document.getElementById('announce_title').value || 'System Alert';
                  const d = document.getElementById('announce_desc').value || 'System maintenance scheduled.';
                  addToastNotification(t, d);
                  alert('System Announcement broadcasted successfully!');
                }}>
                  📢 Broadcast System Alert
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── DRIVER MOBILE SIMULATOR VIEW ────────────────────────────────────── */}
        {activeRole === 'driver' && (
          <div style={{ display: 'flex', gap: '40px', justifyContent: 'center', alignItems: 'flex-start' }}>
            
            {/* Real Smartphone Notch Frame Mock */}
            <div className="mobile-simulator-frame pulse-glow" style={{ border: '12px solid #1e293b' }}>
              <div className="mobile-simulator-notch"></div>
              
              <div className="mobile-simulator-screen">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                  <h3 style={{ fontSize: '15px' }}>📱 Driver App</h3>
                  <span className="badge badge-success" style={{ fontSize: '9px' }}>CDL Connected</span>
                </div>

                {/* Simulated assigned load card */}
                <div className="glass-card" style={{ marginBottom: '20px', padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--accent-blue)' }}>{selectedLoad.loadNumber}</span>
                    <span className="badge badge-warning" style={{ fontSize: '9px' }}>{selectedLoad.status.replace('_', ' ').toUpperCase()}</span>
                  </div>
                  
                  <p style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>PICKUP FROM:</p>
                  <p style={{ fontSize: '12px', fontWeight: '600', marginBottom: '8px' }}>{selectedLoad.pickupLocation.fullAddress}</p>
                  
                  <p style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>DELIVER TO:</p>
                  <p style={{ fontSize: '12px', fontWeight: '600', marginBottom: '10px' }}>{selectedLoad.deliveryLocation.fullAddress}</p>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', borderTop: '1px solid var(--border-color)', paddingTop: '10px' }}>
                    <span>Rate: <strong>${selectedLoad.totalRate}</strong></span>
                    <span>Distance: <strong>{selectedLoad.totalMiles} mi</strong></span>
                  </div>
                </div>

                {/* Mobile controls inside mockup */}
                <h4 style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '8px' }}>Simulated Mobile Actions</h4>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
                  <button className="btn-primary" style={{ background: isSimulatingGPS ? 'var(--danger)' : 'var(--accent-gradient)', fontSize: '13px', padding: '8px 16px' }} onClick={toggleGPSSimulator}>
                    {isSimulatingGPS ? '⏹️ Stop Driving Simulation' : '🚛 Start Simulated Route (Atlanta -> Charlotte)'}
                  </button>

                  <div className="glass-card" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                      <span>Driving Velocity:</span>
                      <strong>{simulatedSpeed} mph</strong>
                    </div>
                    <input type="range" min="0" max="80" value={simulatedSpeed} onChange={e => setSimulatedSpeed(Number(e.target.value))} style={{ width: '100%', cursor: 'pointer' }} />
                  </div>
                </div>

                <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '15px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '5px' }}>Driver Quick-Status Updater</p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button className="btn-secondary" style={{ fontSize: '11px', padding: '6px 8px' }} onClick={() => addToastNotification('Driver Update', 'Tommy updated status: En Route to Pickup.')}>En Route</button>
                    <button className="btn-secondary" style={{ fontSize: '11px', padding: '6px 8px' }} onClick={() => addToastNotification('Driver Update', 'Tommy updated status: Loaded cargo.')}>Loaded</button>
                    <button className="btn-secondary" style={{ fontSize: '11px', padding: '6px 8px' }} onClick={() => addToastNotification('Driver Update', 'Tommy updated status: Delived, POD signed.')}>Delivered</button>
                    <button className="btn-secondary" style={{ fontSize: '11px', padding: '6px 8px', borderColor: 'var(--danger)', color: 'var(--danger)' }} onClick={() => addToastNotification('Dispatched Breakdown Exception', 'Tommy reported flat tire on I-85.')}>⚠️ Flat Tire</button>
                  </div>
                </div>
              </div>
            </div>

            {/* Simulated Desktop Map side view so Driver Sim is engaging */}
            <div className="glass-panel" style={{ flex: 1, padding: '24px', height: '760px', display: 'flex', flexDirection: 'column' }}>
              <h2 style={{ marginBottom: '10px' }}>Real-Time Simulator Telemetry Map</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>Observe Leaflet dynamic truck emoji transitions, geofencing radii, and breadcrumb trails as the mobile simulation runs.</p>
              
              <div style={{ flex: 1, minHeight: '400px' }}>
                <FleetMap drivers={drivers} activeLoad={selectedLoad} breadcrumbs={breadcrumbs} />
              </div>

              <div className="glass-card" style={{ marginTop: '20px' }}>
                <h4>Geofencing Alert Notifications Log</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '120px', overflowY: 'auto', marginTop: '10px' }}>
                  {notifications.map(n => (
                    <div key={n._id} style={{ fontSize: '12px', background: 'rgba(255,255,255,0.03)', padding: '6px 12px', borderRadius: '6px', borderLeft: '3px solid var(--accent-blue)' }}>
                      <strong>{n.title}:</strong> {n.message}
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ── GENERIC SUB-TAB PAGE RENDERS ───────────────────────────────────── */}
        {activeTab === 'loads' && (
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h2 style={{ marginBottom: '20px' }}>Platform Active Load Board</h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
              {loads.map(load => (
                <div key={load._id} className="glass-card" style={{ borderLeft: `4px solid ${load.status === 'posted' ? 'var(--accent-blue)' : 'var(--success)'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '16px' }}>{load.loadNumber}</span>
                    <span className="badge badge-success">{load.status.toUpperCase()}</span>
                  </div>

                  <h4>Commodity: {load.commodity}</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>Weight: {load.weight} lbs | Equipment: {load.equipmentType.toUpperCase()}</p>
                  
                  <div style={{ margin: '15px 0', borderTop: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)', padding: '10px 0', fontSize: '13px' }}>
                    <p>📍 <strong>Pickup:</strong> {load.pickupLocation.fullAddress}</p>
                    <p style={{ marginTop: '4px' }}>🏁 <strong>Delivery:</strong> {load.deliveryLocation.fullAddress}</p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '18px', fontWeight: '800', color: 'var(--success)' }}>${load.totalRate.toFixed(2)}</span>
                    <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => { setSelectedLoad(load); setActiveTab('dashboard'); }}>
                      🔍 View Tracker
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '600px' }}>
            <h2 style={{ marginBottom: '10px' }}>Dispatch Central Messenger</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>Secure communication with drivers on route</p>

            <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '20px', background: 'rgba(0,0,0,0.2)', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {chatMessages.map(msg => {
                const isMe = msg.senderId === (user ? user._id : 'dispatcher');
                return (
                  <div key={msg._id} style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%', background: isMe ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.08)', padding: '10px 16px', borderRadius: '12px', borderBottomRightRadius: isMe ? '2px' : '12px', borderBottomLeftRadius: isMe ? '12px' : '2px' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>{msg.senderRole.toUpperCase()}</span>
                    <p style={{ fontSize: '14px' }}>{msg.message}</p>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: '10px' }}>
              <input className="form-control" style={{ flex: 1 }} placeholder="Type secure message..." value={chatInput} onChange={e => setChatInput(e.target.value)} />
              <button className="btn-primary" type="submit" style={{ width: '100px' }}>Send</button>
            </form>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h2 style={{ marginBottom: '10px' }}>Document Locker Desk</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '30px' }}>Securely upload and approve driver CDL credentials and shipment receipts</p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
              <div className="glass-card">
                <span className="badge badge-success">APPROVED</span>
                <h3 style={{ marginTop: '10px' }}>Driver CDL License</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '8px 0' }}>CDL Class A compliance checked.</p>
                <p style={{ fontSize: '11px', color: 'var(--warning)' }}>⚠️ Expiry: 365 Days Left</p>
              </div>

              <div className="glass-card">
                <span className="badge badge-success">APPROVED</span>
                <h3 style={{ marginTop: '10px' }}>DOT Authority</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '8px 0' }}>Carrier MC compliance.</p>
                <p style={{ fontSize: '11px', color: 'var(--success)' }}>Verified Active</p>
              </div>

              <div className="glass-card" style={{ border: '2px dashed var(--border-color)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', cursor: 'pointer', padding: '40px' }} onClick={() => alert('Demo Mode: Select file from system dialog.')}>
                <span style={{ fontSize: '32px' }}>➕</span>
                <h4 style={{ marginTop: '10px' }}>Upload CDL / Medical</h4>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>PDF / JPG max size 10MB</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h2 style={{ marginBottom: '10px' }}>Financial Settlements & Payouts</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '30px' }}>Track automated ACH payments, Net 30 invoices, and platform carrier earnings</p>

            <div className="kpi-grid">
              <div className="glass-card" style={{ background: 'linear-gradient(135deg, rgba(34,197,94,0.05) 0%, rgba(0,0,0,0.4) 100%)' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Carrier Paid Earnings</p>
                <h2 style={{ fontSize: '28px', color: 'var(--success)', marginTop: '5px' }}>${earnings.totalEarned.toFixed(2)}</h2>
              </div>
              <div className="glass-card" style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.05) 0%, rgba(0,0,0,0.4) 100%)' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Net 30 Pending Payouts</p>
                <h2 style={{ fontSize: '28px', color: 'var(--warning)', marginTop: '5px' }}>${earnings.totalPending.toFixed(2)}</h2>
              </div>
            </div>

            <div className="glass-card" style={{ marginTop: '20px' }}>
              <h3 style={{ marginBottom: '15px' }}>Stripe ACH Settlements History</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '10px 0' }}>Invoice ID</th>
                    <th>Shipment Description</th>
                    <th>Payment Method</th>
                    <th>Gross Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 0' }}>INV-2026-00045</td>
                    <td>Fresh Produce strawberries haulage</td>
                    <td>Stripe ACH bank</td>
                    <td>$698.25</td>
                    <td><span className="badge badge-warning">Processing</span></td>
                  </tr>
                  <tr>
                    <td style={{ padding: '14px 0' }}>INV-2026-00044</td>
                    <td>Heavy Steel Plates distribution Indy</td>
                    <td>QuickPay ACH card (2%)</td>
                    <td>$1,751.75</td>
                    <td><span className="badge badge-success">Settled & Paid</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
