const mongoose = require('mongoose');
const User = require('../models/User.model');
const Load = require('../models/Load.model');
const { CurrentLocation } = require('../models/Location.model');
require('dotenv').config();

const users = [
  {
    firstName: 'Admin',
    lastName: 'User',
    email: 'admin@logitrack.com',
    password: 'password123',
    role: 'admin',
    status: 'approved',
    isApproved: true,
    profile: {
      companyName: 'LogiTrack Corporate Office',
      phone: '+1 (555) 019-2834',
      address: '100 Main St',
      city: 'Chicago',
      state: 'IL',
      zip: '60601',
    },
  },
  {
    firstName: 'Robert',
    lastName: 'Broker',
    email: 'broker@logitrack.com',
    password: 'password123',
    role: 'broker',
    status: 'approved',
    isApproved: true,
    profile: {
      companyName: 'Apex Logistics Inc',
      mcNumber: 'MC890123',
      dotNumber: 'DOT987654',
      phone: '+1 (555) 014-9988',
      address: '250 Freight Way',
      city: 'Dallas',
      state: 'TX',
      zip: '75201',
    },
  },
  {
    firstName: 'David',
    lastName: 'Shipper',
    email: 'dealer@logitrack.com',
    password: 'password123',
    role: 'dealer',
    status: 'approved',
    isApproved: true,
    profile: {
      companyName: 'Prime Distribution Corp',
      phone: '+1 (555) 017-4455',
      address: '400 Industrial Blvd',
      city: 'Atlanta',
      state: 'GA',
      zip: '30301',
    },
  },
  {
    firstName: 'Tommy',
    lastName: 'Trucker',
    email: 'driver@logitrack.com',
    password: 'password123',
    role: 'driver',
    status: 'approved',
    isApproved: true,
    driverStatus: 'available',
    profile: {
      phone: '+1 (555) 012-3456',
      licenseNumber: 'CDL889977',
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      truckType: 'reefer',
      truckNumber: 'TRK-505',
      trailerNumber: 'TRL-909',
      safetyRating: 4.8,
      totalRatings: 12,
      insuranceProvider: 'SafeHaul Assurance',
      insuranceExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      insuranceCoverage: 1000000,
    },
  },
  {
    firstName: 'Sarah',
    lastName: 'Dispatcher',
    email: 'dispatcher@logitrack.com',
    password: 'password123',
    role: 'dispatcher',
    status: 'approved',
    isApproved: true,
    profile: {
      companyName: 'LogiTrack Dispatch Desk',
      phone: '+1 (555) 016-7711',
      address: '77 Dispatch Lane',
      city: 'St. Louis',
      state: 'MO',
      zip: '63101',
    },
  },
];

const seedDB = async () => {
  try {
    console.log('🔄 Connecting to Database for seeding...');
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/logitrack');
    console.log('✅ Connected.');

    // Clear existing
    console.log('🧹 Clearing collections...');
    await User.deleteMany({});
    await Load.deleteMany({});
    await CurrentLocation.deleteMany({});
    console.log('✅ Cleared.');

    // Seed Users
    console.log('👥 Seeding users...');
    const seededUsers = [];
    for (const u of users) {
      const user = new User(u);
      await user.save();
      seededUsers.push(user);
      console.log(`   - Seeded ${user.role}: ${user.email}`);
    }

    const broker = seededUsers.find((u) => u.role === 'broker');
    const dealer = seededUsers.find((u) => u.role === 'dealer');
    const driver = seededUsers.find((u) => u.role === 'driver');
    const dispatcher = seededUsers.find((u) => u.role === 'dispatcher');

    // Seed Loads
    console.log('📦 Seeding load shipments...');
    const sampleLoads = [
      {
        postedBy: broker._id,
        postedByRole: 'broker',
        pickupLocation: {
          street: '1200 Logistics Dr',
          city: 'Atlanta',
          state: 'GA',
          zip: '30336',
          lat: 33.7490,
          lng: -84.3880,
          fullAddress: 'Atlanta Logistics Depot, Atlanta, GA',
        },
        deliveryLocation: {
          street: '950 Commerce Way',
          city: 'Charlotte',
          state: 'NC',
          zip: '28202',
          lat: 35.2271,
          lng: -80.8431,
          fullAddress: 'Charlotte Fulfillment Hub, Charlotte, NC',
        },
        pickupDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
        deliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        pickupTime: '08:00 AM',
        deliveryTime: '04:00 PM',
        commodity: 'Fresh Produce (Strawberries)',
        weight: 42000,
        equipmentType: 'reefer',
        ratePerMile: 2.85,
        totalMiles: 245,
        totalRate: 698.25,
        status: 'posted',
        specialInstructions: 'Maintain temperature strictly at 34°F. Pre-cool trailer before pickup.',
      },
      {
        postedBy: dealer._id,
        postedByRole: 'dealer',
        pickupLocation: {
          street: '450 Industrial Parkway',
          city: 'Indianapolis',
          state: 'IN',
          zip: '46201',
          lat: 39.7684,
          lng: -86.1581,
          fullAddress: 'Indy Steel Fab, Indianapolis, IN',
        },
        deliveryLocation: {
          street: '88 Steel Mill Rd',
          city: 'Chicago',
          state: 'IL',
          zip: '60608',
          lat: 41.8781,
          lng: -87.6298,
          fullAddress: 'Midwest Warehousing, Chicago, IL',
        },
        pickupDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        deliveryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        pickupTime: '10:00 AM',
        deliveryTime: '02:00 PM',
        commodity: 'Steel Coils',
        weight: 46000,
        equipmentType: 'flatbed',
        ratePerMile: 3.50,
        totalMiles: 180,
        totalRate: 630.00,
        status: 'assigned',
        assignedCarrier: broker._id, // Assigned to broker's carrier arm
        assignedDriver: driver._id,
        assignedDispatcher: dispatcher._id,
        specialInstructions: 'Requires heavy duty straps and chains. Tarps mandatory.',
      },
      {
        postedBy: broker._id,
        postedByRole: 'broker',
        pickupLocation: {
          street: '600 Distribution Ave',
          city: 'St. Louis',
          state: 'MO',
          zip: '63102',
          lat: 38.6270,
          lng: -90.1994,
          fullAddress: 'St. Louis Distribution, St. Louis, MO',
        },
        deliveryLocation: {
          street: '1400 Commerce St',
          city: 'Kansas City',
          state: 'MO',
          zip: '64106',
          lat: 39.0997,
          lng: -94.5786,
          fullAddress: 'Kansas City Logistics Center, Kansas City, MO',
        },
        pickupDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        deliveryDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
        pickupTime: '09:00 AM',
        deliveryTime: '01:00 PM',
        commodity: 'Automotive Parts',
        weight: 38000,
        equipmentType: 'dry_van',
        ratePerMile: 2.50,
        totalMiles: 250,
        totalRate: 625.00,
        status: 'in_transit',
        assignedDriver: driver._id,
        assignedDispatcher: dispatcher._id,
        specialInstructions: 'Clean dry van requested. Sweep out trailer before loading.',
      },
    ];

    for (const l of sampleLoads) {
      const load = new Load(l);
      await load.save();
      console.log(`   - Seeded Load ${load.loadNumber}: ${load.commodity}`);

      // Seed driver current location for in_transit load
      if (l.status === 'in_transit') {
        const halfwayLat = (l.pickupLocation.lat + l.deliveryLocation.lat) / 2;
        const halfwayLng = (l.pickupLocation.lng + l.deliveryLocation.lng) / 2;

        await CurrentLocation.create({
          driverId: driver._id.toString(),
          loadId: load._id.toString(),
          latitude: halfwayLat,
          longitude: halfwayLng,
          speed: 62,
          heading: 270,
          status: 'on-route',
          timestamp: new Date(),
        });
        console.log(`     💡 Seeded initial location tracking for driver ${driver.firstName}`);
      }
    }

    console.log('\n🌟 Database seeded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding error:', err.message);
    process.exit(1);
  }
};

seedDB();
