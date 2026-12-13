const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const connectDB = require('../src/config/database');
const User = require('../src/models/User');
const Report = require('../src/models/Report');
const Notification = require('../src/models/Notification');
const HotspotService = require('../src/services/hotspotService');

async function ensureUser({ name, email, password, role, department, staffTier, supervisorId, phone }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name,
      email,
      password,
      role,
      department,
      staffTier,
      supervisorId,
      phone,
    });
  } else {
    let changed = false;
    if (role && user.role !== role) {
      user.role = role;
      changed = true;
    }
    if (department && user.department !== department) {
      user.department = department;
      changed = true;
    }
    if (staffTier && user.staffTier !== staffTier) {
      user.staffTier = staffTier;
      changed = true;
    }
    if (supervisorId && String(user.supervisorId || '') !== String(supervisorId)) {
      user.supervisorId = supervisorId;
      changed = true;
    }
    if (changed) {
      await user.save({ validateBeforeSave: false });
    }
  }
  return user;
}

async function seedHotspots() {
  await connectDB();

  // 1. Ensure required demo roles & Tier-2 supervisors exist
  const citizen = await ensureUser({
    name: 'Aarav Sharma',
    email: 'citizen@example.com',
    password: 'password123',
    role: 'citizen',
    phone: '+919876543210',
  });

  const admin = await ensureUser({
    name: 'Admin Control Officer',
    email: 'admin@civickural.gov.in',
    password: 'password123',
    role: 'admin',
    department: 'general',
    phone: '+919811122233',
  });

  const supSanitation = await ensureUser({
    name: 'Supervisor Kavitha Sundaram (Sanitation)',
    email: 'sup.sanitation@civickural.gov.in',
    password: 'password123',
    role: 'staff',
    department: 'sanitation',
    staffTier: 2,
    phone: '+919840112233',
  });

  const supPwd = await ensureUser({
    name: 'Supervisor Karthik Raja (PWD)',
    email: 'sup.pwd@civickural.gov.in',
    password: 'password123',
    role: 'staff',
    department: 'public_works',
    staffTier: 2,
    phone: '+919842223344',
  });

  const fieldSanitation = await ensureUser({
    name: 'Field Officer Mani Selvam',
    email: 'staff.sanitation@civickural.gov.in',
    password: 'password123',
    role: 'staff',
    department: 'sanitation',
    staffTier: 1,
    supervisorId: supSanitation._id,
    phone: '+919840334455',
  });

  // 2. Idempotently replace prior hotspot seed tickets
  await Report.deleteMany({ reportId: /^RPT-HS-/ });

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000);

  const seedReports = [
    // --- Cluster 1 (CRITICAL): T. Nagar / Anna Salai, Chennai (~35m - 95m spacing) ---
    {
      reportId: 'RPT-HS-C1-1',
      title: 'Burst sewage main overflowing near Usman Road flyover',
      description: 'Raw sewage flooding pedestrian sidewalk and bus bay for two days.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Sewage & Drainage Overflow',
      priority: 'Critical',
      priorityScore: 90,
      trustScore: 0.94,
      trustTier: 'HIGH_INTEGRITY',
      multiCitizenConfirmations: 2,
      upvotes: 11,
      status: 'Assigned',
      citizenId: citizen._id,
      assignedStaffId: fieldSanitation._id,
      supervisorId: supSanitation._id,
      location: {
        type: 'Point',
        coordinates: [80.2341, 13.0418],
        address: 'Usman Rd, T. Nagar, Chennai',
      },
      createdAt: hoursAgo(62),
      sla: {
        baseHours: 24,
        forecastedHours: 24,
        expectedResolutionDate: hoursAgo(38),
        isBreached: true,
        breachedAt: hoursAgo(38),
        escalationLevel: 1,
      },
    },
    {
      reportId: 'RPT-HS-C1-2',
      title: 'Blocked storm drain stagnating wastewater at Panagal Park',
      description: 'Drainage grille clogged with plastic waste causing foul odor and mosquitoes.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Sewage & Drainage Overflow',
      priority: 'Critical',
      priorityScore: 86,
      trustScore: 0.9,
      trustTier: 'HIGH_INTEGRITY',
      multiCitizenConfirmations: 1,
      upvotes: 8,
      status: 'In Progress',
      citizenId: citizen._id,
      assignedStaffId: fieldSanitation._id,
      supervisorId: supSanitation._id,
      location: {
        type: 'Point',
        coordinates: [80.23445, 13.04215],
        address: 'Usman Rd, T. Nagar, Chennai',
      },
      createdAt: hoursAgo(48),
      sla: {
        baseHours: 24,
        forecastedHours: 24,
        expectedResolutionDate: hoursAgo(24),
        isBreached: true,
        breachedAt: hoursAgo(24),
        escalationLevel: 1,
      },
    },
    {
      reportId: 'RPT-HS-C1-3',
      title: 'Overflowing compactor bin outside Ranganathan Street junction',
      description: 'Garbage uncollected for 3 days spilling onto carriageway.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Garbage & Solid Waste Dump',
      priority: 'High',
      priorityScore: 82,
      trustScore: 0.88,
      trustTier: 'HIGH_INTEGRITY',
      multiCitizenConfirmations: 1,
      upvotes: 6,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.2338, 13.04145],
        address: 'Usman Rd, T. Nagar, Chennai',
      },
      createdAt: hoursAgo(28),
      sla: {
        baseHours: 48,
        forecastedHours: 48,
        expectedResolutionDate: new Date(now + 20 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C1-4',
      title: 'Market organic waste dump behind Anna Salai bus shelter',
      description: 'Rotting vegetable waste attracting stray dogs and blocking footpath.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Garbage & Solid Waste Dump',
      priority: 'High',
      priorityScore: 84,
      trustScore: 0.85,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 5,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.23365, 13.04205],
        address: 'Anna Salai, T. Nagar, Chennai',
      },
      createdAt: hoursAgo(18),
      sla: {
        baseHours: 48,
        forecastedHours: 48,
        expectedResolutionDate: new Date(now + 30 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C1-5',
      title: 'Clogged manhole seeping greywater near North Usman Road',
      description: 'Continuous greywater leak outside school gate creating health hazard.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Sewage & Drainage Overflow',
      priority: 'High',
      priorityScore: 85,
      trustScore: 0.91,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 7,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.23455, 13.04155],
        address: 'Usman Rd, T. Nagar, Chennai',
      },
      createdAt: hoursAgo(10),
      sla: {
        baseHours: 48,
        forecastedHours: 48,
        expectedResolutionDate: new Date(now + 38 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },

    // --- Cluster 2 (HIGH): Gandhipuram / Cross Cut Road, Coimbatore (~40m - 95m spacing) ---
    {
      reportId: 'RPT-HS-C2-1',
      title: 'Deep road crater near Cross Cut Road signal',
      description: 'Two-wheelers skidding daily due to unpatched trench excavation.',
      category: 'INFRASTRUCTURE_SAFETY',
      tier1: 'Infrastructure & Civic Policy',
      tier2: 'Public Works Dept (PWD)',
      tier3: 'Infrastructure & Safety Hazards',
      priority: 'High',
      priorityScore: 70,
      trustScore: 0.86,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 4,
      status: 'In Progress',
      citizenId: citizen._id,
      supervisorId: supPwd._id,
      location: {
        type: 'Point',
        coordinates: [76.9558, 11.0168],
        address: 'Cross Cut Rd, Gandhipuram, Coimbatore',
      },
      createdAt: hoursAgo(72),
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: new Date(now + 24 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C2-2',
      title: 'Broken median barrier & exposed rebar on 100 Feet Road junction',
      description: 'Damaged concrete divider jutting into fast lane.',
      category: 'INFRASTRUCTURE_SAFETY',
      tier1: 'Infrastructure & Civic Policy',
      tier2: 'Public Works Dept (PWD)',
      tier3: 'Infrastructure & Safety Hazards',
      priority: 'High',
      priorityScore: 68,
      trustScore: 0.82,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 3,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [76.95615, 11.0172],
        address: 'Cross Cut Rd, Gandhipuram, Coimbatore',
      },
      createdAt: hoursAgo(50),
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: new Date(now + 46 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C2-3',
      title: 'Collapsed concrete slab on Gandhipuram pedestrian walkway',
      description: 'Open utility duct under broken pavement slab poses fall hazard.',
      category: 'INFRASTRUCTURE_SAFETY',
      tier1: 'Infrastructure & Civic Policy',
      tier2: 'Public Works Dept (PWD)',
      tier3: 'Infrastructure & Safety Hazards',
      priority: 'High',
      priorityScore: 67,
      trustScore: 0.84,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 4,
      status: 'Assigned',
      citizenId: citizen._id,
      supervisorId: supPwd._id,
      location: {
        type: 'Point',
        coordinates: [76.9554, 11.0165],
        address: 'Cross Cut Rd, Gandhipuram, Coimbatore',
      },
      createdAt: hoursAgo(36),
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: new Date(now + 60 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C2-4',
      title: 'Cracked asphalt and sunken manhole near Central Bus Stand',
      description: 'Heavy bus traffic causing sunken manhole rim depression.',
      category: 'INFRASTRUCTURE_SAFETY',
      tier1: 'Infrastructure & Civic Policy',
      tier2: 'Public Works Dept (PWD)',
      tier3: 'Infrastructure & Safety Hazards',
      priority: 'High',
      priorityScore: 69,
      trustScore: 0.8,
      trustTier: 'HIGH_INTEGRITY',
      upvotes: 2,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [76.9563, 11.01705],
        address: '100 Feet Rd, Gandhipuram, Coimbatore',
      },
      createdAt: hoursAgo(22),
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: new Date(now + 74 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },

    // --- Cluster 3 (MODERATE): Adyar / Lattice Bridge Road, Chennai (~40m - 85m spacing) ---
    {
      reportId: 'RPT-HS-C3-1',
      title: 'Three LED streetlights non-functional along LB Road',
      description: 'Stretch near Adyar Depot completely dark after 7 PM.',
      category: 'SERVICE_DELIVERY',
      tier1: 'Infrastructure & Utilities',
      tier2: 'Electrical & Lighting Cell',
      tier3: 'Streetlight Outage',
      priority: 'Medium',
      priorityScore: 46,
      trustScore: 0.78,
      trustTier: 'STANDARD',
      upvotes: 2,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.2565, 13.0067],
        address: 'LB Road, Adyar, Chennai',
      },
      createdAt: hoursAgo(40),
      sla: {
        baseHours: 72,
        forecastedHours: 72,
        expectedResolutionDate: new Date(now + 32 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C3-2',
      title: 'Flickering high-mast lamp at Adyar Telephone Exchange corner',
      description: 'Timer relay faulty causing intermittent blackout at crosswalk.',
      category: 'SERVICE_DELIVERY',
      tier1: 'Infrastructure & Utilities',
      tier2: 'Electrical & Lighting Cell',
      tier3: 'Streetlight Outage',
      priority: 'Medium',
      priorityScore: 48,
      trustScore: 0.76,
      trustTier: 'STANDARD',
      upvotes: 3,
      status: 'In Progress',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.2568, 13.0070],
        address: 'LB Road, Adyar, Chennai',
      },
      createdAt: hoursAgo(30),
      sla: {
        baseHours: 72,
        forecastedHours: 72,
        expectedResolutionDate: new Date(now + 42 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-C3-3',
      title: 'Streetlight feeder pillar door open near Adyar Indira Nagar gate',
      description: 'Exposed junction switch box needs urgent latching and fuse check.',
      category: 'SERVICE_DELIVERY',
      tier1: 'Infrastructure & Utilities',
      tier2: 'Electrical & Lighting Cell',
      tier3: 'Streetlight Outage',
      priority: 'Medium',
      priorityScore: 43,
      trustScore: 0.75,
      trustTier: 'STANDARD',
      upvotes: 1,
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.25615, 13.0064],
        address: 'LB Road, Adyar, Chennai',
      },
      createdAt: hoursAgo(14),
      sla: {
        baseHours: 72,
        forecastedHours: 72,
        expectedResolutionDate: new Date(now + 58 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },

    // --- 2 Isolated Noise Outliers (>5 km away; filtered by DBSCAN label == -1) ---
    {
      reportId: 'RPT-HS-OUT-1',
      title: 'Isolated stray garbage bag pile near Ambattur Estate',
      description: 'Single corner pile far from other active reports.',
      category: 'SANITATION_HYGIENE',
      tier1: 'Public Health & Sanitation',
      tier2: 'Sanitation Board',
      tier3: 'Garbage & Solid Waste Dump',
      priority: 'Low',
      priorityScore: 30,
      trustScore: 0.75,
      trustTier: 'STANDARD',
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [80.1548, 13.1143],
        address: 'Ambattur Industrial Estate, Chennai',
      },
      createdAt: hoursAgo(12),
      sla: {
        baseHours: 72,
        forecastedHours: 72,
        expectedResolutionDate: new Date(now + 60 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
    {
      reportId: 'RPT-HS-OUT-2',
      title: 'Isolated damaged kerbstone in Singanallur',
      description: 'Single cracked kerbstone near bus stop.',
      category: 'INFRASTRUCTURE_SAFETY',
      tier1: 'Infrastructure & Civic Policy',
      tier2: 'Public Works Dept (PWD)',
      tier3: 'Infrastructure & Safety Hazards',
      priority: 'Low',
      priorityScore: 32,
      trustScore: 0.74,
      trustTier: 'STANDARD',
      status: 'Submitted',
      citizenId: citizen._id,
      location: {
        type: 'Point',
        coordinates: [77.0289, 11.0012],
        address: 'Trichy Rd, Singanallur, Coimbatore',
      },
      createdAt: hoursAgo(8),
      sla: {
        baseHours: 96,
        forecastedHours: 96,
        expectedResolutionDate: new Date(now + 88 * 3600 * 1000),
        isBreached: false,
        escalationLevel: 0,
      },
    },
  ];

  await Report.insertMany(seedReports);
  console.log(`Inserted ${seedReports.length} spatial seed reports (3 clusters + 2 outliers).`);

  // Ensure initial hotspot alerts can be generated for verification runs
  await Notification.deleteMany({ type: 'HOTSPOT_ALERT' });

  const result = await HotspotService.refreshHotspots({
    windowDays: 30,
    epsMeters: 150,
    minSamples: 3,
  });

  console.log(
    `Hotspots refreshed via ${result.engineSource}: ${result.clusters.length} cluster(s), ${result.alertsCreated} supervisor alert(s) dispatched.`
  );
  for (const c of result.clusters) {
    console.log(
      `  - [${c.severity}] ${c.addressLabel} (${c.category}) | reports=${c.reportCount} breached=${c.breachedCount} risk=${c.riskScore} radius=${c.radiusMeters}m`
    );
  }

  console.log(`Seeded accounts: citizen=${citizen.email}, supSanitation=${supSanitation.email}, supPwd=${supPwd.email}, admin=${admin.email}`);
  await mongoose.connection.close();
}

seedHotspots()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Failed to seed hotspots:', err);
    process.exit(1);
  });
