'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default Leaflet icon paths
const fixLeafletIcons = () => {
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
};

// Custom Truck DivIcon Generator
const getTruckIcon = (status) => {
  let color = '#22c55e'; // Green (on-route)
  if (status === 'stopped') color = '#ef4444'; // Red
  else if (status === 'delayed') color = '#f59e0b'; // Yellow

  return L.divIcon({
    html: `<div class="marker-pin-truck pulse-glow" style="background: ${color}; transform: scale(1.1); font-size: 20px; display: flex; justify-content: center; align-items: center; border-radius: 50%; border: 2px solid white; width: 40px; height: 40px; box-shadow: 0 4px 12px rgba(0,0,0,0.35);">🚛</div>`,
    className: 'custom-truck-marker',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
};

// Custom Pickup/Delivery Icons
const getEmojiIcon = (emoji) => {
  return L.divIcon({
    html: `<div style="font-size: 26px; filter: drop-shadow(0 2px 5px rgba(0,0,0,0.4));">${emoji}</div>`,
    className: 'custom-emoji-marker',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
};

// Map Recenter Controller
function MapController({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.flyTo(center, 9, { animate: true, duration: 1.5 });
    }
  }, [center]);
  return null;
}

export default function FleetMap({ drivers = [], activeLoad = null, breadcrumbs = [] }) {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    fixLeafletIcons();
    setIsClient(true);
  }, []);

  if (!isClient) return <div className="glass-panel" style={{ height: '500px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>🛰️ Initializing Real-Time Map System...</div>;

  // Compute map center
  let mapCenter = [39.8283, -98.5795]; // Geographical center of the US
  if (activeLoad && activeLoad.pickupLocation && activeLoad.pickupLocation.lat) {
    mapCenter = [activeLoad.pickupLocation.lat, activeLoad.pickupLocation.lng];
  } else if (drivers.length > 0 && drivers[0].location) {
    mapCenter = [drivers[0].location.latitude, drivers[0].location.longitude];
  }

  // Current active driver position if viewing a load
  const activeDriverLoc = activeLoad && drivers.find(d => d._id === activeLoad.assignedDriver?._id)?.location;

  return (
    <div className="map-container-wrapper">
      <MapContainer
        center={mapCenter}
        zoom={activeLoad ? 7 : 4}
        style={{ height: '100%', width: '100%' }}
        zoomControl={true}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />

        {/* 1. Recenter map dynamically */}
        {activeDriverLoc && (
          <MapController center={[activeDriverLoc.latitude, activeDriverLoc.longitude]} />
        )}

        {/* 2. Render all active drivers on Map (for Dispatcher/Admin or active load) */}
        {drivers.map((driver) => {
          if (!driver.location || !driver.location.latitude || !driver.location.longitude) return null;
          return (
            <Marker
              key={driver._id}
              position={[driver.location.latitude, driver.location.longitude]}
              icon={getTruckIcon(driver.location.status)}
            >
              <Popup>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: '12px' }}>
                  <h4 style={{ color: 'var(--accent-blue)', marginBottom: '5px' }}>🚛 {driver.firstName} {driver.lastName}</h4>
                  <p><strong>Driver ID:</strong> {driver._id.slice(-6).toUpperCase()}</p>
                  <p><strong>Status:</strong> <span style={{ textTransform: 'capitalize' }}>{driver.location.status}</span></p>
                  <p><strong>Current Speed:</strong> {driver.location.speed} mph</p>
                  {driver.location.loadId && <p><strong>Active Load ID:</strong> {driver.location.loadId.slice(-6).toUpperCase()}</p>}
                  <p><strong>Last Updated:</strong> {new Date(driver.location.timestamp).toLocaleTimeString()}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* 3. Render active Load Pickup & Delivery points, zones and routing lines */}
        {activeLoad && activeLoad.pickupLocation && activeLoad.pickupLocation.lat && (
          <>
            {/* Pickup Marker */}
            <Marker
              position={[activeLoad.pickupLocation.lat, activeLoad.pickupLocation.lng]}
              icon={getEmojiIcon('📍')}
            >
              <Popup>
                <div style={{ fontSize: '12px' }}>
                  <strong>Pickup Point (📍)</strong>
                  <p>{activeLoad.pickupLocation.fullAddress || 'Origin'}</p>
                  <p>Scheduled: {new Date(activeLoad.pickupDate).toLocaleDateString()}</p>
                </div>
              </Popup>
            </Marker>

            {/* Pickup Geofence Circle (500m = 0.5km) */}
            <Circle
              center={[activeLoad.pickupLocation.lat, activeLoad.pickupLocation.lng]}
              radius={500}
              pathOptions={{ color: '#3b82f6', dashArray: '5, 5', fillOpacity: 0.1 }}
            />

            {/* Delivery Marker */}
            <Marker
              position={[activeLoad.deliveryLocation.lat, activeLoad.deliveryLocation.lng]}
              icon={getEmojiIcon('🏁')}
            >
              <Popup>
                <div style={{ fontSize: '12px' }}>
                  <strong>Delivery Point (🏁)</strong>
                  <p>{activeLoad.deliveryLocation.fullAddress || 'Destination'}</p>
                  <p>Deadline: {new Date(activeLoad.deliveryDate).toLocaleDateString()}</p>
                </div>
              </Popup>
            </Marker>

            {/* Delivery Geofence Circle (500m = 0.5km) */}
            <Circle
              center={[activeLoad.deliveryLocation.lat, activeLoad.deliveryLocation.lng]}
              radius={500}
              pathOptions={{ color: '#22c55e', dashArray: '5, 5', fillOpacity: 0.1 }}
            />

            {/* Breadcrumb Trail (Dashed Blue Line, connecting last 100 historical points) */}
            {breadcrumbs.length > 0 && (
              <Polyline
                positions={breadcrumbs.map(p => [p.latitude, p.longitude])}
                pathOptions={{ color: '#3b82f6', dashArray: '5, 10', weight: 3, opacity: 0.6 }}
              />
            )}

            {/* Route Line (Orange Solid Line from active position to delivery destination) */}
            {activeDriverLoc && (
              <Polyline
                positions={[
                  [activeDriverLoc.latitude, activeDriverLoc.longitude],
                  [activeLoad.deliveryLocation.lat, activeLoad.deliveryLocation.lng]
                ]}
                pathOptions={{ color: '#f97316', weight: 3, opacity: 0.8 }}
              />
            )}
          </>
        )}
      </MapContainer>
    </div>
  );
}
