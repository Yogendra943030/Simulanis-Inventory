
import { User, UserRole, Asset, Request, RequestStatus, Deployment } from './types';

export const APP_NAME = "Simulanis";

export const MOCK_USERS: User[] = [
  {
    id: 'u-1',
    name: 'Admin User',
    email: 'admin@e9ogral.com',
    role: UserRole.ADMIN,
    isActive: true,
    department: 'IT Operations',
    phoneNumber: '+1-555-0101'
  },
  {
    id: 'u-2',
    name: 'John Employee',
    email: 'john@e9ogral.com',
    role: UserRole.USER,
    isActive: true,
    department: 'Sales',
    phoneNumber: '+1-555-0102'
  },
  {
    id: 'u-3',
    name: 'Sarah Guard',
    email: 'guard@e9ogral.com',
    role: UserRole.GUARD,
    isActive: true,
    department: 'Security',
    phoneNumber: '+1-555-0199' // Guard Hotline
  }
];

export const MOCK_ASSETS: Asset[] = [
  {
    id: 'a-1',
    name: 'MacBook Pro 16"',
    serialNumber: 'MBP-2024-X99',
    category: 'Laptop',
    status: 'AVAILABLE',
    imageUrl: 'https://picsum.photos/200/200?random=1',
    description: 'High performance laptop for development'
  },
  {
    id: 'a-2',
    name: 'Dell XPS 15',
    serialNumber: 'DELL-5520-B21',
    category: 'Laptop',
    status: 'AVAILABLE',
    imageUrl: 'https://picsum.photos/200/200?random=2',
    description: 'Standard issue laptop'
  },
  {
    id: 'a-3',
    name: 'Sony Alpha Camera',
    serialNumber: 'SNY-CAM-001',
    category: 'Camera',
    status: 'IN_USE',
    imageUrl: 'https://picsum.photos/200/200?random=3',
    description: 'For marketing events'
  },
  {
    id: 'a-4',
    name: 'Projector 4K',
    serialNumber: 'EPS-PROJ-882',
    category: 'Equipment',
    status: 'AVAILABLE',
    imageUrl: 'https://picsum.photos/200/200?random=4',
    description: 'Conference room projector'
  },
  {
    id: 'a-5',
    name: 'Cisco Router 2900',
    serialNumber: 'CSC-2900-881',
    category: 'Network',
    status: 'DEPLOYED',
    imageUrl: 'https://picsum.photos/200/200?random=5',
    description: 'Network Gateway'
  },
  {
    id: 'a-6',
    name: 'Dell PowerEdge',
    serialNumber: 'DEL-PE-7721',
    category: 'Server',
    status: 'DEPLOYED',
    imageUrl: 'https://picsum.photos/200/200?random=6',
    description: 'Rack Server'
  }
];

export const MOCK_DEPLOYMENTS: Deployment[] = [
  // Aditya Birla Group - Pantaloons - Multiple locations
  {
    id: 'dep-1',
    clientGroup: 'Aditya Birla Group',
    companyName: 'Pantaloons',
    locationName: 'Mumbai',
    clientName: 'Pantaloons',
    location: 'Mumbai',
    address: 'Phoenix Mall, Lower Parel, Mumbai 400013',
    contactPerson: 'Rahul Sharma',
    contactNumber: '+91-98765-43210',
    contactDesignation: 'Store IT Manager',
    items: [MOCK_ASSETS[4]],
    deploymentDate: '2024-01-10',
    deployedBy: 'u-1',
    notes: 'VR trial zone - Phase 1'
  },
  {
    id: 'dep-2',
    clientGroup: 'Aditya Birla Group',
    companyName: 'Pantaloons',
    locationName: 'Delhi',
    clientName: 'Pantaloons',
    location: 'Delhi',
    address: 'Select City Walk, Saket, New Delhi 110017',
    contactPerson: 'Priya Mehta',
    contactNumber: '+91-99876-54321',
    contactDesignation: 'Regional IT Head',
    items: [MOCK_ASSETS[5]],
    deploymentDate: '2024-01-15',
    deployedBy: 'u-1',
    notes: 'Interactive display setup'
  },
  {
    id: 'dep-3',
    clientGroup: 'Aditya Birla Group',
    companyName: 'Pantaloons',
    locationName: 'Jaipur',
    clientName: 'Pantaloons',
    location: 'Jaipur',
    address: 'World Trade Park, Malviya Nagar, Jaipur 302017',
    contactPerson: 'Amit Kumar',
    contactNumber: '+91-97654-32109',
    contactDesignation: 'Store Manager',
    items: [MOCK_ASSETS[3]],
    deploymentDate: '2024-01-20',
    deployedBy: 'u-1',
    notes: 'Presentation equipment for events'
  },
  // Aditya Birla Group - Ambuja Cement
  {
    id: 'dep-4',
    clientGroup: 'Aditya Birla Group',
    companyName: 'Ambuja Cement',
    locationName: 'Delhi Plant',
    clientName: 'Ambuja Cement',
    location: 'Delhi Plant',
    address: 'Industrial Area, Faridabad, Haryana 121001',
    contactPerson: 'Vikram Singh',
    contactNumber: '+91-98123-45678',
    contactDesignation: 'Plant IT Head',
    items: [MOCK_ASSETS[4], MOCK_ASSETS[5]],
    deploymentDate: '2024-02-05',
    deployedBy: 'u-1',
    notes: 'Safety training VR deployment'
  },
  // Tata Group - TCS
  {
    id: 'dep-5',
    clientGroup: 'Tata Group',
    companyName: 'TCS',
    locationName: 'Pune',
    clientName: 'TCS',
    location: 'Pune',
    address: 'Hinjewadi IT Park, Pune 411057',
    contactPerson: 'Sneha Reddy',
    contactNumber: '+91-99887-76655',
    contactDesignation: 'Innovation Lab Manager',
    items: [MOCK_ASSETS[3], MOCK_ASSETS[4]],
    deploymentDate: '2023-12-05',
    deployedBy: 'u-1',
    notes: 'R&D Lab equipment'
  },
  {
    id: 'dep-6',
    clientGroup: 'Tata Group',
    companyName: 'TCS',
    locationName: 'Bangalore',
    clientName: 'TCS',
    location: 'Bangalore',
    address: 'Electronic City, Bangalore 560100',
    contactPerson: 'Karthik Nair',
    contactNumber: '+91-98765-11223',
    contactDesignation: 'Tech Lead',
    items: [MOCK_ASSETS[5]],
    deploymentDate: '2024-01-22',
    deployedBy: 'u-1',
    notes: 'Training center setup'
  },
  // Tata Group - Tata Steel
  {
    id: 'dep-7',
    clientGroup: 'Tata Group',
    companyName: 'Tata Steel',
    locationName: 'Jamshedpur',
    clientName: 'Tata Steel',
    location: 'Jamshedpur',
    address: 'Tata Steel Works, Jamshedpur 831001',
    contactPerson: 'Ajay Prakash',
    contactNumber: '+91-97654-88990',
    contactDesignation: 'Safety Officer',
    items: [MOCK_ASSETS[4]],
    deploymentDate: '2024-01-25',
    deployedBy: 'u-1',
    notes: 'Safety simulation equipment'
  },
  // Independent Company - Multiple locations
  {
    id: 'dep-8',
    companyName: 'ABC Textiles',
    locationName: 'Surat',
    clientName: 'ABC Textiles',
    location: 'Surat',
    address: 'Textile Market, Ring Road, Surat 395002',
    contactPerson: 'Mahesh Patel',
    contactNumber: '+91-98245-67890',
    contactDesignation: 'Factory Manager',
    items: [MOCK_ASSETS[3]],
    deploymentDate: '2024-02-01',
    deployedBy: 'u-1',
    notes: 'Quality inspection system'
  },
  {
    id: 'dep-9',
    companyName: 'ABC Textiles',
    locationName: 'Mumbai',
    clientName: 'ABC Textiles',
    location: 'Mumbai',
    address: 'Bhiwandi, Thane 421302',
    contactPerson: 'Rakesh Jain',
    contactNumber: '+91-99321-45678',
    contactDesignation: 'Operations Head',
    items: [MOCK_ASSETS[5]],
    deploymentDate: '2024-02-10',
    deployedBy: 'u-1',
    notes: 'Warehouse management system'
  },
  // Independent Company - Single location
  {
    id: 'dep-10',
    companyName: 'Intus Pharma',
    locationName: 'Gujarat HQ',
    clientName: 'Intus Pharma',
    location: 'Gujarat HQ',
    address: 'GIDC Ankleshwar, Gujarat 393002',
    contactPerson: 'Dr. Nitin Shah',
    contactNumber: '+91-97890-12345',
    contactDesignation: 'CTO',
    items: [MOCK_ASSETS[4], MOCK_ASSETS[5], MOCK_ASSETS[3]],
    deploymentDate: '2024-01-08',
    deployedBy: 'u-1',
    notes: 'Full lab setup with training modules'
  }
];

export const MOCK_REQUESTS: Request[] = [
  {
    id: 'req-1',
    userId: 'u-2',
    user: MOCK_USERS[1],
    itemIds: ['a-3'],
    items: [MOCK_ASSETS[2]],
    status: RequestStatus.APPROVED,
    requestDate: new Date().toISOString(),
    returnDate: new Date(Date.now() + 86400000 * 3).toISOString(),
    purpose: 'Product photo shoot',
    approvedBy: 'u-1',
    approvedAt: new Date().toISOString(),
    gateVerified: false,
    gatePassCode: 'GP-9123'
  },
  {
    id: 'req-2',
    userId: 'u-2',
    user: MOCK_USERS[1],
    itemIds: ['a-1'],
    items: [MOCK_ASSETS[0]],
    status: RequestStatus.PENDING,
    requestDate: new Date().toISOString(),
    returnDate: new Date(Date.now() + 86400000 * 7).toISOString(),
    purpose: 'My laptop is broken, need loaner',
    gateVerified: false
  },
  {
    id: 'req-3',
    userId: 'u-2',
    user: MOCK_USERS[1],
    itemIds: ['a-2'],
    items: [MOCK_ASSETS[1]],
    status: RequestStatus.REJECTED,
    requestDate: new Date(Date.now() - 86400000 * 5).toISOString(),
    returnDate: new Date(Date.now() + 86400000 * 2).toISOString(),
    purpose: 'Gaming test',
    approvedBy: 'u-1',
    rejectionReason: 'Not business critical',
    gateVerified: false
  }
];

// Override request reason options (Guard absent / Process exception)
export const OVERRIDE_REASON_OPTIONS = {
  GUARD_OPERATIONAL: [
    { value: 'guard_away', label: 'Guard temporarily away (washroom / lunch / patrol)' },
    { value: 'shift_handover', label: 'Guard shift change / handover ongoing' },
    { value: 'device_unavailable', label: 'Guard device unavailable (phone dead / app crash / network issue)' },
    { value: 'guard_absent', label: 'Guard absent / no replacement assigned' },
    { value: 'guard_login_issue', label: 'Guard login issue (forgot password)' },
    { value: 'power_outage', label: 'Power/internet outage at gate' }
  ],
  PROCESS_EXCEPTION: [
    { value: 'urgent_client', label: 'Urgent client visit / meeting (immediate exit required)' },
    { value: 'time_critical_dispatch', label: 'Asset already packed / loaded and time-critical dispatch (courier/driver waiting)' },
    { value: 'guard_refuses', label: 'Guard present but refuses / policy confusion' },
    { value: 'verification_mismatch', label: 'Asset verification mismatch but supervisor override needed (serial no. not visible, sticker damaged etc.)' }
  ]
};
