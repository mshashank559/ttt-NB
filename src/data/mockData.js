// Mock data for Tech Team Tracker matching Google Sheet columns

export const ROLES = {
  upper_management: { id: 'upper_management', label: 'Upper Management', short: 'UM' },
  management: { id: 'management', label: 'Management', short: 'MG' },
  tsm: { id: 'tsm', label: 'TM', short: 'TM' },
  tse: { id: 'tse', label: 'TE', short: 'TE' },
  marketing_tl: { id: 'marketing_tl', label: 'Marketing TL', short: 'MTL' },
  marketing_sr: { id: 'marketing_sr', label: 'Marketing SR', short: 'MSR' },
  recruiter: { id: 'recruiter', label: 'Recruiter / POC', short: 'POC' },
  external_user: { id: 'external_user', label: 'External User', short: 'EXT' },
};

// Marketing Teams (Team Mukesh & Team Shivam)
export const MARKETING_TEAMS = [
  { id: 'team-mukesh', name: 'Team Mukesh', leadId: 'u-1791911058812', leadName: 'Mukesh Chaudhary', leadEmail: 'mukesh@netbounceplacement.com' },
  { id: 'team-shivam', name: 'Team Shivam', leadId: 'u-1791911115518', leadName: 'Shivam Barot', leadEmail: 'shivam.b@netbounceplacement.com' },
];

export const POC_USERS_BY_TEAM = {
  'team-mukesh': [],
  'team-shivam': [],
};

// Stable Code Name Lookup Mappings
export const TSE_CODE_NAMES = {
  // Real Name -> Code Name mappings
  'Harit verma': 'Abhishek',
  'Harit Verma': 'Abhishek',
  'Harit': 'Abhishek',
  'Prem makwana': 'Kiran',
  'Prem': 'Kiran',
  'Shaurya mishra': 'Henil',
  'Shaurya': 'Henil',
  'Nikunj kataria': 'Saurav',
  'Nikunj': 'Saurav',
  'Jindal patel': 'Divya',
  'Jindal': 'Divya',
  'Amber Afreen': 'Smriti',
  'Amber': 'Smriti',
  'Rashika Sharma': 'Jemimah',
  'Rashika': 'Jemimah',
  'AARTI VISHWAKARMA': 'Shreya',
  'Aarti Vishwakarma': 'Shreya',
  'Aarti': 'Shreya',
  'Rahul Sharma': 'Rishi',
  'Ananya Verma': 'Aria',
  'Vikram Singh': 'Vivan',
  'Sana Qureshi': 'Sara',

  // Code Name -> Code Name mappings
  'Abhishek': 'Abhishek',
  'Kiran': 'Kiran',
  'Henil': 'Henil',
  'Saurav': 'Saurav',
  'Divya': 'Divya',
  'Smriti': 'Smriti',
  'Jemimah': 'Jemimah',
  'jemimah': 'Jemimah',
  'Shreya': 'Shreya',
  'Rishi': 'Rishi',
  'Aria': 'Aria',
  'Vivan': 'Vivan',
  'Sara': 'Sara',
};

export const TSM_CODE_NAMES = {
  'Aditya Mishra': 'Aditya Mishra',
  'Aditya': 'Aditya Mishra',
  'Rohan Kapoor': 'TSM Titan',
  'Rohan': 'TSM Titan',
  'Neha Iyer': 'TSM Nova',
  'Neha': 'TSM Nova',
  'TSM Titan': 'TSM Titan',
  'TSM Nova': 'TSM Nova',
};

export const isExcludedFromTseAssign = (u) => {
  if (!u) return false;
  const name = (u.name || '').trim().toLowerCase();
  const codeName = (u.codeName || '').trim().toLowerCase();
  const id = (u.id || '').trim();

  // Exclude Sachin, Sachin Patel, and TSM Titan (Rohan Kapoor)
  if (name === 'sachin' || name === 'sachin patel' || name === 'tsm titan') return true;
  if (codeName === 'sachin' || codeName === 'sachin patel') return true;
  if (codeName === 'tsm titan' && id !== 'u-1791926042864' && name !== 'aditya mishra') return true;
  if (name.startsWith('sachin')) return true;
  if (id === 'u-tsm-sachin' || id === 'u-1793044171859' || id === 'u-tsm-rohan') return true;
  return false;
};

export const getTseCodeName = (name) => {
  if (!name || name === 'Unassigned' || name === 'Code Name Unassigned') return 'Unassigned';
  if (TSE_CODE_NAMES[name]) return TSE_CODE_NAMES[name];
  const matching = TECH_SUPPORT_TEAM.find(t => 
    t.employeeName.toLowerCase().includes(name.toLowerCase()) || 
    t.supportName.toLowerCase() === name.toLowerCase() ||
    t.id === name
  );
  if (matching) return matching.supportName;
  return 'Unassigned';
};

export const getTsmCodeName = (name) => {
  if (!name || name === 'Unassigned' || name === 'Code Name Unassigned') return 'Unassigned';
  return TSM_CODE_NAMES[name] || 'Unassigned';
};

export const MARKETING_SR_USERS = [
  // Team Mukesh SRs
  {
    id: 'u-sr-mukesh-01',
    name: 'Prajapati Snehal Vijaykumar',
    email: 'snehal.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-01',
    tttNbId: 'TTT-NB-MSR-01',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sr_snehal',
  },
  {
    id: 'u-sr-mukesh-02',
    name: 'Ritik Kumar Gupta',
    email: 'ritik.g@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-02',
    tttNbId: 'TTT-NB-MSR-02',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=sr_ritik',
  },
  {
    id: 'u-sr-mukesh-03',
    name: 'Ausafkhan Yasinkhan Pathan',
    email: 'ausafkhan.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-03',
    tttNbId: 'TTT-NB-MSR-03',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=sr_ausafkhan',
  },
  {
    id: 'u-sr-mukesh-04',
    name: 'Chaudhari Himanshu',
    email: 'himanshu.c@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-04',
    tttNbId: 'TTT-NB-MSR-04',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=sr_himanshu_c',
  },
  {
    id: 'u-sr-mukesh-05',
    name: 'Vaidh Deepkumar Janakkumar',
    email: 'deepkumar.v@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-05',
    tttNbId: 'TTT-NB-MSR-05',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sr_deepkumar',
  },
  {
    id: 'u-sr-mukesh-06',
    name: 'Rohan N Soni',
    email: 'rohan.s@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-06',
    tttNbId: 'TTT-NB-MSR-06',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=sr_rohan_soni',
  },
  {
    id: 'u-sr-mukesh-07',
    name: 'Mukesh Chaudhary SR',
    email: 'mukesh.sr@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-07',
    tttNbId: 'TTT-NB-MSR-07',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    teamLeadId: 'u-1791911058812',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=sr_mukesh_sr',
  },
  // Team Shivam SRs
  {
    id: 'u-sr-shivam-01',
    name: 'Vishal Suthar',
    email: 'vishal.s@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-08',
    tttNbId: 'TTT-NB-MSR-08',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=sr_vishal',
  },
  {
    id: 'u-sr-shivam-02',
    name: 'Riyen Sukhadiya',
    email: 'riyen.s@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-09',
    tttNbId: 'TTT-NB-MSR-09',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sr_riyen',
  },
  {
    id: 'u-sr-shivam-03',
    name: 'Smit H Patel',
    email: 'smit.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-10',
    tttNbId: 'TTT-NB-MSR-10',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=sr_smit',
  },
  {
    id: 'u-sr-shivam-04',
    name: 'Mohammed Rehan Shaikh',
    email: 'rehan.s@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-11',
    tttNbId: 'TTT-NB-MSR-11',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=sr_rehan',
  },
  {
    id: 'u-sr-shivam-05',
    name: 'Himanshu Barot',
    email: 'himanshu.b@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-12',
    tttNbId: 'TTT-NB-MSR-12',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=sr_himanshu_b',
  },
  {
    id: 'u-sr-shivam-06',
    name: 'Yug Patel',
    email: 'yug.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-13',
    tttNbId: 'TTT-NB-MSR-13',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sr_yug',
  },
  {
    id: 'u-sr-shivam-07',
    name: 'Jinesh Pandya',
    email: 'jinesh.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'marketing_sr',
    dept: 'Marketing',
    empId: 'TTT-NB-MSR-14',
    tttNbId: 'TTT-NB-MSR-14',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    teamLeadId: 'u-1791911115518',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=sr_jinesh',
  },
];

export const USERS = [
  {
    id: 'u-shashank-01',
    name: 'Shashank Mishra',
    email: 'shashank.m@netbounceplacement.com',
    password: '_Shas@061',
    role: 'management',
    dept: 'Operations',
    empId: 'TTT-NB-001',
    tttNbId: 'TTT-NB-001',
    joined: new Date().toISOString().slice(0, 10),
    status: 'Active',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
  },
  {
    id: 'u-1791910268004',
    name: 'Aditi Mohapatra',
    email: 'aditi.m@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'management',
    dept: 'Operations',
    empId: 'TTT-NB-002',
    tttNbId: 'TTT-NB-002',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=avt_Cameron_11',
  },
  {
    id: 'u-1791910325800',
    name: 'Sneha Agrawal',
    email: 'sneha.a@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'management',
    dept: 'Operations',
    empId: 'TTT-NB-003',
    tttNbId: 'TTT-NB-003',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=avt_Logan_8',
  },
  {
    id: 'u-1792015875137',
    name: 'Shilp Patel MM',
    email: 'shilp@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'management',
    dept: 'Operations',
    empId: 'TTT-NB-022',
    tttNbId: 'TTT-NB-022',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=avt_Jordan_2',
  },
  {
    id: 'u-1791910498589',
    name: 'Dwijen Barot',
    email: 'dwijen@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'upper_management',
    dept: 'Executive',
    empId: 'TTT-NB-007',
    tttNbId: 'TTT-NB-007',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_Finley_19',
  },
  {
    id: 'u-1791910366610',
    name: 'Rudra Patel',
    email: 'rudra.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'upper_management',
    dept: 'Executive',
    empId: 'TTT-NB-004',
    tttNbId: 'TTT-NB-004',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_Avery_7',
  },
  {
    id: 'u-1791910405849',
    name: 'Shilp Patel',
    email: 'shilp.p@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'upper_management',
    dept: 'Executive',
    empId: 'TTT-NB-005',
    tttNbId: 'TTT-NB-005',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=tech_Amari_24',
  },
  {
    id: 'u-1791910463173',
    name: 'Nisrag Patel',
    email: 'nisarg@netbounceplacement.com',
    password: 'NetBounce@2026',
    role: 'upper_management',
    dept: 'Executive',
    empId: 'TTT-NB-006',
    tttNbId: 'TTT-NB-006',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=tech_Alex_1',
  },
  {
    id: 'u-tsm-sachin',
    name: 'Sachin',
    email: 'sachin@netbounceplacement.com',
    password: 'TSM@123',
    role: 'tsm',
    dept: 'Tech Support',
    empId: 'TTT-NB-022',
    tttNbId: 'TTT-NB-022',
    codeName: 'Sachin',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_sachin_22',
  },
  {
    id: 'u-1791926042864',
    name: 'Aditya Mishra',
    email: 'aditya.m@netbounceplacement.com',
    password: 'TSM@123',
    role: 'tsm',
    dept: 'Tech Support',
    empId: 'TTT-NB-020',
    tttNbId: 'TTT-NB-020',
    codeName: 'Aditya Mishra',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_Kendall_17',
  },
  {
    id: 'u-tsm-rohan',
    name: 'Rohan Kapoor',
    email: 'rohan.k@netbounceplacement.com',
    password: 'TSM@123',
    role: 'tsm',
    dept: 'Tech Support',
    empId: 'TTT-NB-TSM-01',
    tttNbId: 'TTT-NB-TSM-01',
    codeName: 'TSM Titan',
    status: 'Active',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
  },
  {
    id: 'u-1791911058812',
    name: 'Mukesh Chaudhary',
    email: 'mukesh@netbounceplacement.com',
    password: 'MTL@123',
    role: 'marketing_tl',
    dept: 'Marketing',
    empId: 'TTT-NB-016',
    tttNbId: 'TTT-NB-016',
    teamId: 'team-mukesh',
    teamName: 'Team Mukesh',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_Kendall_17',
  },
  {
    id: 'u-1791911115518',
    name: 'Shivam Barot',
    email: 'shivam.b@netbounceplacement.com',
    password: 'MTL@123',
    role: 'marketing_tl',
    dept: 'Marketing',
    empId: 'TTT-NB-017',
    tttNbId: 'TTT-NB-017',
    teamId: 'team-shivam',
    teamName: 'Team Shivam',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=tech_Dakota_12',
  },
  {
    id: 'u-1791910812799',
    name: 'Abhishek',
    email: 'nbtech1@netbounceplacement.com',
    password: 'TSM@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-001',
    tttNbId: 'TSE-NB-001',
    codeName: 'Abhishek',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=port_Blake_26',
  },
  {
    id: 'u-1791910865708',
    name: 'Henil',
    email: 'nbtech2@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-003',
    tttNbId: 'TSE-NB-003',
    codeName: 'Henil',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=crea_Dakota_12',
  },
  {
    id: 'u-1791910844293',
    name: 'Kiran',
    email: 'nbtech3@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-002',
    tttNbId: 'TSE-NB-002',
    codeName: 'Kiran',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=avt_Rowan_14',
  },
  {
    id: 'u-1791910900310',
    name: 'Saurav',
    email: 'nbtech4@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-004',
    tttNbId: 'TSE-NB-004',
    codeName: 'Saurav',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=crea_Jordan_2',
  },
  {
    id: 'u-1791910926064',
    name: 'Divya',
    email: 'divya.c@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-005',
    tttNbId: 'TSE-NB-005',
    codeName: 'Divya',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=tech_Finley_19',
  },
  {
    id: 'u-1791910948923',
    name: 'Smriti',
    email: 'nbtech6@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-006',
    tttNbId: 'TSE-NB-006',
    codeName: 'Smriti',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=avt_Kai_21',
  },
  {
    id: 'u-1791910976518',
    name: 'jemimah',
    email: 'nbtech5@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-007',
    tttNbId: 'TSE-NB-007',
    codeName: 'jemimah',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=crea_Peyton_16',
  },
  {
    id: 'u-1791910998393',
    name: 'Shreya',
    email: 'nbtech7@netbounceplacement.com',
    password: 'TSE@123',
    role: 'tse',
    dept: 'Tech Support',
    empId: 'TSE-NB-008',
    tttNbId: 'TSE-NB-008',
    codeName: 'Shreya',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/notionists/svg?seed=tech_Logan_8',
  },
  {
    id: 'u-manpatel-01',
    name: 'Manpatel',
    email: 'manpatel@external.com',
    password: 'Password@123',
    role: 'external_user',
    dept: 'External',
    empId: 'TTT-NB-EXT-01',
    tttNbId: 'TTT-NB-EXT-01',
    codeName: 'Manpatel',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/personas/svg?seed=manpatel_external_01',
  },
  ...MARKETING_SR_USERS,
];

const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0,10); };

// Sheet Column Options (Includes RUC)
export const TASK_TYPES = ['Interview', 'TAC', 'TQC', 'JDC', 'Demo', 'RUC'];
export const TASK_STATUSES = ['Done', 'Pending', 'Reschedule', 'Cancel', 'Not Possible'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
export const CATEGORIES = ['Technical Assessment', 'Coding Evaluation', 'Live Interview', 'Demo Session', 'Screening'];

export const INITIAL_TASKS = [];
export const INTERVIEW_STATUSES = [
  'Scheduled',
  'Interview Rescheduled',
  'Interview Completed - Feedback Received',
  'Interview Completed - Feedback Pending',
  'Cleared',
  'Rejected',
  'Hold'
];
export const INITIAL_INTERVIEWS = [];
export const INITIAL_NOTIFICATIONS = [];
export const INITIAL_EVENTS = [];

export const permissionsByRole = {
  upper_management: ['dashboard', 'tasks', 'interviews', 'calendar', 'feedback', 'analytics', 'reports', 'notifications', 'profile', 'chats'],
  management: ['dashboard', 'tasks', 'interviews', 'calendar', 'feedback', 'analytics', 'notifications', 'team', 'reports', 'users', 'settings', 'profile', 'chats'],
  tsm: ['dashboard', 'tasks', 'interviews', 'calendar', 'feedback', 'analytics', 'notifications', 'team', 'users', 'profile', 'chats'],
  tse: ['dashboard', 'tasks', 'calendar', 'notifications', 'profile', 'chats'],
  marketing_tl: ['dashboard', 'tasks', 'interviews', 'calendar', 'feedback', 'reports', 'notifications', 'profile', 'chats'],
  marketing_sr: ['dashboard', 'tasks', 'interviews', 'calendar', 'feedback', 'notifications', 'profile', 'chats'],
  recruiter: ['dashboard', 'tasks', 'interviews', 'calendar', 'notifications', 'profile', 'chats'],
  external_user: ['dashboard', 'tasks', 'feedback', 'notifications', 'profile'],
};

export function calculateOverallRating(candidateFeedback, marketingReview) {
  // Case A: Candidate feedback exists + Marketing review does NOT exist
  if (candidateFeedback?.submitted && !marketingReview?.reviewed) {
    const candidateScore = Number(candidateFeedback.performanceRating || candidateFeedback.experienceRating || 0);
    return {
      score: candidateScore,
      formatted: candidateScore.toFixed(2),
      state: 'CANDIDATE_ONLY',
      hasCandidate: true,
      hasMarketing: false,
      label: `${candidateScore.toFixed(1)} / 5`,
    };
  }

  // Case B: Candidate feedback exists + Marketing review EXISTS
  if (candidateFeedback?.submitted && marketingReview?.reviewed) {
    const candidateScore = Number(candidateFeedback.performanceRating || candidateFeedback.experienceRating || 0);
    const marketingScore = Number(marketingReview.overallRating || 0);
    // Default recommended weighting: Candidate Feedback = 70%, Marketing Review = 30%
    const combined = (candidateScore * 0.70) + (marketingScore * 0.30);
    const rounded = Math.round(combined * 100) / 100;
    return {
      score: rounded,
      formatted: rounded.toFixed(2),
      state: 'COMBINED',
      hasCandidate: true,
      hasMarketing: true,
      label: `${rounded.toFixed(2)} / 5`,
    };
  }

  // Case C: Candidate feedback does NOT exist + Marketing review EXISTS
  if (!candidateFeedback?.submitted && marketingReview?.reviewed) {
    const marketingScore = Number(marketingReview.overallRating || 0);
    return {
      score: marketingScore,
      formatted: marketingScore.toFixed(2),
      state: 'MARKETING_ONLY',
      hasCandidate: false,
      hasMarketing: true,
      label: `${marketingScore.toFixed(1)} / 5`,
    };
  }

  // Case D: Neither exists
  return {
    score: null,
    formatted: null,
    state: 'NOT_RATED',
    hasCandidate: false,
    hasMarketing: false,
    label: 'Not Rated',
  };
}

export const TECH_SUPPORT_TEAM = [
  { id: 'TSE-NB-001', supportName: 'Abhishek', employeeName: 'Harit verma', email: 'nbtech1@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-002', supportName: 'Kiran', employeeName: 'Prem makwana', email: 'nbtech3@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-003', supportName: 'Henil', employeeName: 'Shaurya mishra', email: 'nbtech2@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-004', supportName: 'Saurav', employeeName: 'Nikunj kataria', email: 'nbtech4@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-005', supportName: 'Divya', employeeName: 'Jindal patel', email: 'divya.c@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-006', supportName: 'Smriti', employeeName: 'Amber Afreen', email: 'smriti.m@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-007', supportName: 'Jemimah', employeeName: 'Rashika Sharma', email: 'jemimah.r@netbounceplacement.com', role: 'Technical Support Engineer' },
  { id: 'TSE-NB-008', supportName: 'Shreya', employeeName: 'AARTI VISHWAKARMA', email: 'shreya.p@netbounceplacement.com', role: 'Technical Support Engineer' },
];

export const INITIAL_FEEDBACK_RECORDS = [];

export const roleIsMarketing = (role) => role === 'marketing_tl' || role === 'marketing_sr' || role === 'recruiter';

export const TSE_IDS = {
  'Abhishek': 'TSE-NB-001',
  'Harit verma': 'TSE-NB-001',
  'Harit Verma': 'TSE-NB-001',
  'Harit': 'TSE-NB-001',
  'u-1791910812799': 'TSE-NB-001',
  'Kiran': 'TSE-NB-002',
  'Prem makwana': 'TSE-NB-002',
  'Prem Makwana': 'TSE-NB-002',
  'Prem': 'TSE-NB-002',
  'u-1791910844293': 'TSE-NB-002',
  'Henil': 'TSE-NB-003',
  'Shaurya mishra': 'TSE-NB-003',
  'Shaurya Mishra': 'TSE-NB-003',
  'Shaurya': 'TSE-NB-003',
  'u-1791910865708': 'TSE-NB-003',
  'Saurav': 'TSE-NB-004',
  'Nikunj kataria': 'TSE-NB-004',
  'Nikunj Kataria': 'TSE-NB-004',
  'Nikunj': 'TSE-NB-004',
  'u-1791910900310': 'TSE-NB-004',
  'Divya': 'TSE-NB-005',
  'Jindal patel': 'TSE-NB-005',
  'Jindal Patel': 'TSE-NB-005',
  'Jindal': 'TSE-NB-005',
  'u-1791910926064': 'TSE-NB-005',
  'Smriti': 'TSE-NB-006',
  'Amber Afreen': 'TSE-NB-006',
  'Amber': 'TSE-NB-006',
  'u-1791910948923': 'TSE-NB-006',
  'jemimah': 'TSE-NB-007',
  'Jemimah': 'TSE-NB-007',
  'Rashika Sharma': 'TSE-NB-007',
  'Rashika': 'TSE-NB-007',
  'u-1791910976518': 'TSE-NB-007',
  'Shreya': 'TSE-NB-008',
  'AARTI VISHWAKARMA': 'TSE-NB-008',
  'Aarti Vishwakarma': 'TSE-NB-008',
  'Aarti': 'TSE-NB-008',
  'u-1791910998393': 'TSE-NB-008',
};

export const getTseId = (name, record) => {
  if (record && record.techSupportId && record.techSupportId.startsWith('TSE-NB')) {
    return record.techSupportId;
  }
  const cleanName = (name || record?.techPerson || record?.techSupport || record?.employeeName || '').trim();
  if (cleanName && TSE_IDS[cleanName]) return TSE_IDS[cleanName];

  const assignedId = record?.assigneeId || record?.techSupportId || record?.id;
  if (assignedId && TSE_IDS[assignedId]) return TSE_IDS[assignedId];

  const matchingTse = TECH_SUPPORT_TEAM.find(t =>
    (cleanName && t.supportName.toLowerCase() === cleanName.toLowerCase()) ||
    (cleanName && t.employeeName.toLowerCase().includes(cleanName.toLowerCase())) ||
    t.id === record?.techSupportId ||
    t.id === record?.assigneeId
  );
  if (matchingTse) return matchingTse.id;

  return 'TSE-NB-001';
};

export const TSE_REAL_NAMES = {
  'Abhishek': 'Harit Verma',
  'Harit verma': 'Harit Verma',
  'Harit Verma': 'Harit Verma',
  'Harit': 'Harit Verma',
  'u-1791910812799': 'Harit Verma',
  'TSE-NB-001': 'Harit Verma',
  'Kiran': 'Prem Makwana',
  'Prem makwana': 'Prem Makwana',
  'Prem Makwana': 'Prem Makwana',
  'Prem': 'Prem Makwana',
  'u-1791910844293': 'Prem Makwana',
  'TSE-NB-002': 'Prem Makwana',
  'Henil': 'Shaurya Mishra',
  'Shaurya mishra': 'Shaurya Mishra',
  'Shaurya Mishra': 'Shaurya Mishra',
  'Shaurya': 'Shaurya Mishra',
  'u-1791910865708': 'Shaurya Mishra',
  'TSE-NB-003': 'Shaurya Mishra',
  'Saurav': 'Nikunj Kataria',
  'Nikunj kataria': 'Nikunj Kataria',
  'Nikunj Kataria': 'Nikunj Kataria',
  'Nikunj': 'Nikunj Kataria',
  'u-1791910900310': 'Nikunj Kataria',
  'TSE-NB-004': 'Nikunj Kataria',
  'Divya': 'Jindal Patel',
  'Jindal patel': 'Jindal Patel',
  'Jindal Patel': 'Jindal Patel',
  'Jindal': 'Jindal Patel',
  'u-1791910926064': 'Jindal Patel',
  'TSE-NB-005': 'Jindal Patel',
  'Smriti': 'Amber Afreen',
  'Amber Afreen': 'Amber Afreen',
  'Amber': 'Amber Afreen',
  'u-1791910948923': 'Amber Afreen',
  'TSE-NB-006': 'Amber Afreen',
  'jemimah': 'Rashika Sharma',
  'Jemimah': 'Rashika Sharma',
  'Rashika Sharma': 'Rashika Sharma',
  'Rashika': 'Rashika Sharma',
  'u-1791910976518': 'Rashika Sharma',
  'TSE-NB-007': 'Rashika Sharma',
  'Shreya': 'Aarti Vishwakarma',
  'AARTI VISHWAKARMA': 'Aarti Vishwakarma',
  'Aarti Vishwakarma': 'Aarti Vishwakarma',
  'Aarti': 'Aarti Vishwakarma',
  'u-1791910998393': 'Aarti Vishwakarma',
  'TSE-NB-008': 'Aarti Vishwakarma',
  'Aditya Mishra': 'Aditya Mishra',
  'Aditya': 'Aditya Mishra',
  'TTT-NB-020': 'Aditya Mishra',
  'u-1791926042864': 'Aditya Mishra',
};

export const getTseRealName = (nameOrId) => {
  if (!nameOrId) return '';
  const clean = String(nameOrId).trim();
  if (TSE_REAL_NAMES[clean]) return TSE_REAL_NAMES[clean];
  const matching = TECH_SUPPORT_TEAM.find(t =>
    t.id === clean ||
    t.supportName.toLowerCase() === clean.toLowerCase() ||
    t.employeeName.toLowerCase().includes(clean.toLowerCase())
  );
  if (matching?.employeeName) return matching.employeeName;
  const user = (USERS || []).find(u =>
    u.id === clean ||
    u.empId === clean ||
    u.tttNbId === clean ||
    u.codeName?.toLowerCase() === clean.toLowerCase() ||
    u.name?.toLowerCase() === clean.toLowerCase()
  );
  if (user?.name) return user.name;
  return '';
};

// TE Code-Only View: specific Upper Management users (by email) see only official TSE IDs
// (e.g. TSE-NB-003) — never code names, real names, or emails.
export const TE_CODE_ONLY_VIEW_EMAILS = [
  'rudra.p@netbounceplacement.com',
  'shilp.p@netbounceplacement.com',
];

export const isTeCodeOnlyViewUser = (user) => {
  if (!user) return false;
  const email = String(user.email || '').toLowerCase().trim();
  return email.length > 0 && TE_CODE_ONLY_VIEW_EMAILS.includes(email);
};

export const getTseCodeOnlyLabel = (nameOrId) => {
  if (!nameOrId) return 'Unassigned';
  const clean = String(nameOrId).trim();
  if (!clean || clean === 'Unassigned' || clean === 'Code Name Unassigned') return 'Unassigned';
  if (TSE_IDS[clean]) return TSE_IDS[clean];
  const matching = TECH_SUPPORT_TEAM.find(t =>
    t.id === clean ||
    t.supportName.toLowerCase() === clean.toLowerCase() ||
    t.employeeName.toLowerCase().includes(clean.toLowerCase())
  );
  if (matching) return matching.id;
  const userMatch = (USERS || []).find(u =>
    u.id === clean ||
    u.empId === clean ||
    u.tttNbId === clean ||
    (u.name && u.name.toLowerCase() === clean.toLowerCase()) ||
    (u.codeName && u.codeName.toLowerCase() === clean.toLowerCase())
  );
  if (userMatch && userMatch.role === 'tse') {
    return userMatch.empId || userMatch.tttNbId || 'TSE-NB-XXX';
  }
  return 'TSE-NB-XXX';
};

// -------------------------------------------------------------
// NBChats identity privacy
// - Management / Upper Management (except Rudra & Shilp) & TSM: full view (real name)
// - TSE: sees SR names; other TSE/TSM shown by code name only
// - SR / Marketing TL / Rudra & Shilp (Upper Management): TSE & TSM shown strictly as "Tech Engineer"
// -------------------------------------------------------------
export const CHAT_CODE_ONLY_EMAILS = ['rudra.p@netbounceplacement.com', 'shilp.p@netbounceplacement.com'];
export const CHAT_TECH_ENGINEER_LABEL = 'Tech Engineer';

export const isChatTechEngineerOnlyViewer = (viewer) => {
  if (!viewer) return false;
  const viewerEmail = String(viewer.email || '').toLowerCase().trim();
  const viewerRole = String(viewer.role || '').toLowerCase().trim();
  if (['marketing_sr', 'recruiter', 'marketing_tl'].includes(viewerRole)) return true;
  return viewerRole === 'upper_management' && CHAT_CODE_ONLY_EMAILS.includes(viewerEmail);
};

export const isTechSupportChatPeer = (peer) => {
  if (!peer) return false;
  const role = String(peer.role || '').toLowerCase().trim();
  if (role === 'tse' || role === 'tsm') return true;
  const idOrCode = String(peer.empId || peer.tttNbId || '').trim().toUpperCase();
  if (idOrCode.startsWith('TSE-NB')) return true;
  return Boolean(peer.name && (TSE_IDS[peer.name] || TSM_IDS[peer.name]));
};

export const canMonitorAllChats = (user) =>
  !!user && ['management', 'upper_management', 'marketing_tl'].includes(user.role);

export const getChatPeerLabel = (viewer, peer) => {
  if (!peer) return '';
  if (!viewer) return peer.name || peer.codeName || '';
  const viewerEmail = String(viewer.email || '').toLowerCase().trim();
  const viewerRole = viewer.role;
  const isTsPeer = isTechSupportChatPeer(peer);

  const fullView = ['management', 'upper_management', 'tsm'].includes(viewerRole) &&
    !(viewerRole === 'upper_management' && CHAT_CODE_ONLY_EMAILS.includes(viewerEmail));
  if (fullView) return peer.name || peer.codeName || '';

  if (viewerRole === 'tse') {
    if (isTsPeer) return peer.codeName || getTseCodeOnlyLabel(peer.name || peer.empId || peer.tttNbId);
    return peer.name || peer.codeName || '';
  }

  // SR, recruiter, marketing_tl, and Upper Management Rudra & Shilp
  if (isChatTechEngineerOnlyViewer(viewer) && isTsPeer) {
    return CHAT_TECH_ENGINEER_LABEL;
  }

  if (isTsPeer) return getTseCodeOnlyLabel(peer.name || peer.codeName || peer.empId || peer.tttNbId);
  return peer.name || peer.codeName || '';
};

export const TSM_IDS = {
  'Abhishek': 'TTT-NB-008',
  'Rohan Kapoor': 'TTT-NB-008',
  'Sachin': 'TTT-NB-022',
  'Aditya Mishra': 'TTT-NB-020',
  'Aditya': 'TTT-NB-020',
  'u-1791926042864': 'TTT-NB-020',
  'TSM Titan': 'TTT-NB-008',
  'TSM Nova': 'TTT-NB-008',
};

export const getTsmId = (name, record) => {
  if (record && (record.createdById || record.empId || record.tttNbId)) {
    const idVal = record.empId || record.tttNbId || record.createdById;
    if (typeof idVal === 'string' && idVal.startsWith('TTT-NB')) return idVal;
  }
  if (name && TSM_IDS[name]) return TSM_IDS[name];
  return 'TTT-NB-TSM';
};

// NBChats Groups identity privacy
// - Management / Upper Management / TSM (except Rudra & Shilp): code name + official code number + real name
// - TSE: other TS members by code name; others by real name
// - SR / Marketing TL / Recruiter / Rudra & Shilp: TSE & TSM strictly as "Tech Engineer"
export const canManageGroups = (user) =>
  !!user && ['management', 'upper_management'].includes(user.role);

const getOfficialTsCode = (peer) => {
  if (peer.role === 'tsm') return TSM_IDS[peer.name] || peer.empId || peer.tttNbId || 'TTT-NB-TSM';
  return getTseCodeOnlyLabel(peer.name || peer.codeName || peer.empId || peer.tttNbId);
};

export const getGroupMemberLabel = (viewer, peer) => {
  if (!peer) return '';
  if (!viewer) return peer.name || peer.codeName || '';
  const viewerEmail = String(viewer.email || '').toLowerCase().trim();
  const viewerRole = viewer.role;
  const isTsPeer = isTechSupportChatPeer(peer);

  const fullView = ['management', 'upper_management', 'tsm'].includes(viewerRole) &&
    !(viewerRole === 'upper_management' && CHAT_CODE_ONLY_EMAILS.includes(viewerEmail));
  if (fullView) {
    if (isTsPeer) {
      const parts = [peer.name, peer.codeName, getOfficialTsCode(peer)].filter(Boolean);
      return [...new Set(parts)].join(' • ');
    }
    return peer.name || peer.codeName || '';
  }

  if (viewerRole === 'tse') {
    if (isTsPeer) return peer.codeName || getOfficialTsCode(peer);
    return peer.name || peer.codeName || '';
  }

  // SR, marketing_tl, recruiter, Rudra & Shilp
  if (isChatTechEngineerOnlyViewer(viewer) && isTsPeer) {
    return CHAT_TECH_ENGINEER_LABEL;
  }

  if (isTsPeer) return getOfficialTsCode(peer);
  return peer.name || peer.codeName || '';
};

// Identity Privacy Sanitizer: Never expose TSE or TSM real names or code names to Marketing TL / SR (ONLY their IDs)
export const sanitizeForIdentityPrivacy = (record, role) => {
  if (!record) return record;
  if (roleIsMarketing(role)) {
    const tseId = getTseId(record.techPerson || record.techSupport || record.employeeName, record);
    const tsmId = getTsmId(record.by || record.createdByName, record);
    const copy = { ...record };
    if (copy.techPerson) copy.techPerson = tseId;
    if (copy.techSupport) copy.techSupport = tseId;
    if (copy.codeName) copy.codeName = tseId;
    if (copy.techSupportId) copy.techSupportId = tseId;
    // Strictly mask employee real name
    if (copy.employeeName !== undefined) copy.employeeName = tseId;
    // Mask real tech support email
    if (copy.techSupportEmail) copy.techSupportEmail = '—';
    if (Array.isArray(copy.timeline)) {
      copy.timeline = copy.timeline.map(tl => ({
        ...tl,
        event: (tl.event || '').replace(/\b(Abhishek|Harit|Kiran|Prem|Henil|Shaurya|Saurav|Nikunj|Divya|Jindal|Smriti|Amber|Jemimah|Rashika|Shreya|Aarti)\b/gi, tseId),
        by: tsmId,
      }));
    }
    return copy;
  }
  return record;
};

// Robust External Task / Feedback Detection
export const isExternalRecord = (item) => {
  if (!item) return false;
  return Boolean(
    item.isExternal === true ||
    item.taskSource === 'external' ||
    item.taskClassification === 'External' ||
    item.teamId === 'external' ||
    (item.teamName || '').toLowerCase() === 'external' ||
    item.createdById === 'u-manpatel-01' ||
    item.externalCreatorId === 'u-manpatel-01' ||
    item.assignedSrId === 'u-manpatel-01' ||
    item.pocId === 'u-manpatel-01' ||
    (item.creatorName && item.creatorName.toLowerCase().includes('manpatel')) ||
    (item.externalCreator && item.externalCreator.toLowerCase().includes('manpatel')) ||
    (item.recruiterName && item.recruiterName.toLowerCase().includes('manpatel')) ||
    (item.assignedSrName && item.assignedSrName.toLowerCase().includes('manpatel'))
  );
};

// Canonical Team Lead IDs
export const MUKESH_TL_IDS = ['u-1791911058812'];
export const SHIVAM_TL_IDS = ['u-1791911115518', 'u-1796073475398'];

// Resolve canonical teamId for Marketing TL / Marketing SR (fail-safe against stale user team metadata)
export const resolveMarketingTeamId = (user) => {
  if (!user) return '';
  const role = (user.role || '').toLowerCase();
  const id = String(user.id || user._id || '').trim();
  const name = (user.name || '').toLowerCase().trim();
  const email = (user.email || '').toLowerCase().trim();
  const rawTeamId = (user.teamId || user.team || '').toLowerCase().trim();
  const rawTeamName = (user.teamName || '').toLowerCase().trim();
  const leadId = String(user.teamLeadId || '').trim();

  if (role === 'external_user' || id === 'u-manpatel-01' || name === 'manpatel') return 'external';

  // For Marketing TL, authoritatively map Shivam / Mukesh identity first
  if (role === 'marketing_tl') {
    if (SHIVAM_TL_IDS.includes(id) || name.includes('shivam') || email.includes('shivam')) {
      return 'team-shivam';
    }
    if (MUKESH_TL_IDS.includes(id) || name.includes('mukesh') || email.includes('mukesh')) {
      return 'team-mukesh';
    }
  }

  if (rawTeamId) return rawTeamId;
  if (SHIVAM_TL_IDS.includes(id) || SHIVAM_TL_IDS.includes(leadId) || rawTeamName.includes('shivam')) {
    return 'team-shivam';
  }
  if (MUKESH_TL_IDS.includes(id) || MUKESH_TL_IDS.includes(leadId) || rawTeamName.includes('mukesh')) {
    return 'team-mukesh';
  }
  if (role === 'marketing_tl' && id) return `team-${id}`;
  return '';
};

export const resolveMarketingTeamName = (teamId, user = null) => {
  if (teamId === 'team-shivam') return 'Team Shivam';
  if (teamId === 'team-mukesh') return 'Team Mukesh';
  if (teamId === 'external') return 'External';
  return user?.teamName || '';
};

// Resolve canonical team ownership for any task, interview, feedback, SLA ticket, or notification
export const getRecordTeamId = (item, allUsers = [], allTasks = []) => {
  if (!item) return '';
  if (isExternalRecord(item)) return 'external';

  const cName = (item.candidateName || '').toLowerCase().trim();
  if (cName.includes('samanvi arcot') || cName.includes('mayuri kate')) {
    return 'team-shivam';
  }

  const tId = (item.teamId || item.team || item.marketingTeam || '').toLowerCase().trim();
  const tName = (item.teamName || '').toLowerCase().trim();
  const tLead = String(item.teamLeadId || '').trim();

  if (tId === 'team-shivam' || tName.includes('shivam') || SHIVAM_TL_IDS.includes(tLead)) {
    return 'team-shivam';
  }
  if (tId === 'team-mukesh' || tName.includes('mukesh') || MUKESH_TL_IDS.includes(tLead)) {
    return 'team-mukesh';
  }
  if (tId) return tId;

  // Resolve via linked task when item is a feedback / SLA ticket / notification
  const linkedTaskId = item.taskId || (item.interviewId && String(item.interviewId).startsWith('fb-task-') ? String(item.interviewId).replace('fb-task-', '') : null);
  if (linkedTaskId && Array.isArray(allTasks) && allTasks.length > 0) {
    const linked = allTasks.find(t => String(t.id) === String(linkedTaskId));
    if (linked) {
      const linkedTeam = getRecordTeamId(linked, allUsers, []);
      if (linkedTeam) return linkedTeam;
    }
  }

  // Resolve via assigned SR / POC / creator in users roster
  if (Array.isArray(allUsers) && allUsers.length > 0) {
    const srIds = [item.assignedSrId, item.pocId, item.createdById, item.creatorId, item.recruiterId].filter(Boolean).map(String);
    const srNames = [item.assignedSrName, item.recruiterName, item.createdByName, item.creatorName].filter(Boolean).map(s => String(s).toLowerCase().trim());
    const owner = allUsers.find(u =>
      (u.role === 'marketing_sr' || u.role === 'marketing_tl') && (
        srIds.includes(String(u.id)) ||
        (u.empId && srIds.includes(String(u.empId))) ||
        (u.tttNbId && srIds.includes(String(u.tttNbId))) ||
        (u.name && srNames.includes(u.name.toLowerCase().trim()))
      )
    );
    if (owner) {
      const ownerTeam = resolveMarketingTeamId(owner);
      if (ownerTeam) return ownerTeam;
    }
  }

  return '';
};

export const doesRecordBelongToTeam = (item, targetTeamId, allUsers = [], allTasks = []) => {
  if (!item || !targetTeamId) return false;
  const cleanTarget = String(targetTeamId).toLowerCase().trim();
  if (cleanTarget === 'external') return isExternalRecord(item);
  if (isExternalRecord(item)) return false;

  const recordTeam = getRecordTeamId(item, allUsers, allTasks);
  if (recordTeam) return recordTeam === cleanTarget;

  return false;
};

// Strict Central Data Scoping Filter
export const filterAuthorizedData = (items, currentUser, currentRole, allUsers = [], allTasks = []) => {
  if (!items || !Array.isArray(items)) return [];
  if (!currentUser || !currentRole) return [];

  // 1. Management & Upper Management: authorized cross-team access with real names & code names
  if (currentRole === 'management' || currentRole === 'upper_management') {
    return items;
  }

  // 2. TSE: Can ONLY see candidate tasks/interviews specifically assigned to them (both internal & assigned external tasks)!
  if (currentRole === 'tse') {
    const currentName = (currentUser.name || '').toLowerCase();
    const currentCode = (currentUser.codeName || '').toLowerCase();
    const currentId = currentUser.id;
    const currentEmpId = currentUser.empId || '';

    return items.filter(item => {
      const isAssigneeId = item.assigneeId === currentId ||
        item.interviewerId === currentId ||
        item.techSupportId === currentId ||
        item.techSupportId === currentEmpId ||
        item.techPersonId === currentId ||
        item.techPersonId === currentEmpId ||
        (currentCode && (
          item.assigneeId === currentCode ||
          item.interviewerId === currentCode ||
          item.techSupportId === currentCode ||
          item.techPersonId === currentCode
        ));

      const isTechPersonName = item.techPerson && (
        item.techPerson.toLowerCase() === currentName ||
        (currentCode && item.techPerson.toLowerCase() === currentCode)
      );

      const isCodeName = item.codeName && (
        (currentCode && item.codeName.toLowerCase() === currentCode) ||
        item.codeName.toLowerCase() === currentName
      );

      const isSupportName = item.techSupport && (
        item.techSupport.toLowerCase() === currentName ||
        (currentCode && item.techSupport.toLowerCase() === currentCode)
      );

      const isEmployeeName = item.employeeName && currentName && (
        item.employeeName.toLowerCase().includes(currentName) ||
        currentName.includes(item.employeeName.toLowerCase())
      );

      return isAssigneeId || isTechPersonName || isCodeName || isSupportName || isEmployeeName;
    });
  }

  // 3. Recruiter / POC (Marketing SR): Can ONLY see their own assigned candidates + ID only!
  if (currentRole === 'recruiter') {
    if (!currentUser) return [];
    const currentId = currentUser.id;
    const currentEmpId = currentUser.empId || currentUser.tttNbId;
    const currentName = (currentUser.name || '').toLowerCase().trim();
    const currentEmail = (currentUser.email || '').toLowerCase().trim();
    const userIds = new Set([
      currentId,
      currentUser._id ? String(currentUser._id) : null,
      currentEmpId,
      currentUser.tttNbId,
      currentUser.email,
      currentEmail,
    ].filter(Boolean).map(String));
    const srTeamId = resolveMarketingTeamId(currentUser);

    const isNameMatch = (targetName) => {
      if (!targetName || !currentName) return false;
      const t = targetName.toLowerCase().trim();
      if (t === currentName) return true;
      const currentParts = currentName.split(/\s+/).filter(p => p.length > 1);
      const targetParts = t.split(/\s+/).filter(p => p.length > 1);
      if (currentParts.length >= 2 && targetParts.length >= 2) {
        return currentParts.every(part => targetParts.includes(part)) || targetParts.every(part => currentParts.includes(part));
      }
      return false;
    };

    return items
      .filter(item => {
        if (!item || isExternalRecord(item)) return false;
        const itemTeam = getRecordTeamId(item, allUsers, allTasks);
        if (srTeamId && itemTeam && itemTeam !== srTeamId) return false;
        const isMyItem = Boolean(
          (item.pocId && userIds.has(String(item.pocId))) ||
          (item.assignedSrId && userIds.has(String(item.assignedSrId))) ||
          (item.createdById && userIds.has(String(item.createdById))) ||
          [item.assignedSrEmail, item.createdByEmail, item.creatorEmail].some(email =>
            email && currentEmail && String(email).toLowerCase().trim() === currentEmail
          ) ||
          isNameMatch(item.recruiterName) ||
          isNameMatch(item.assignedSrName) ||
          isNameMatch(item.creatorName) ||
          isNameMatch(item.createdByName)
        );
        return isMyItem;
      })
      .map(item => sanitizeForIdentityPrivacy(item, currentRole));
  }

  // 4. Marketing TL (Mukesh, Shivam, etc.):
  // STRICT DATA ISOLATION: Can ONLY see candidates/feedback/tasks belonging exclusively to their own team (External tasks strictly forbidden)
  if (currentRole === 'marketing_tl') {
    const currentTeamId = resolveMarketingTeamId(currentUser);
    if (!currentTeamId) return [];

    return items
      .filter(item => doesRecordBelongToTeam(item, currentTeamId, allUsers, allTasks))
      .map(item => sanitizeForIdentityPrivacy(item, currentRole));
  }

  // 5. Marketing SR (Senior Recruiter):
  // STRICT DATA ISOLATION: SRS users can ONLY view their own interviews, related feedback, and assigned tasks,
  // strictly scoped within their own team without access to other teams or other team members' data.
  if (currentRole === 'marketing_sr') {
    if (!currentUser) return [];
    const srTeamId = resolveMarketingTeamId(currentUser);
    const currentEmail = (currentUser.email || '').toLowerCase().trim();
    const currentName = (currentUser.name || '').toLowerCase().trim();
    const userIds = new Set([
      currentUser.id,
      currentUser._id ? String(currentUser._id) : null,
      currentUser.empId,
      currentUser.tttNbId,
      currentUser.email,
      currentEmail,
    ].filter(Boolean).map(String));

    const isNameMatch = (targetName) => {
      if (!targetName || !currentName) return false;
      const t = targetName.toLowerCase().trim();
      if (t === currentName) return true;
      // Handle variations like "Smit H Patel" vs "Smit Patel"
      const currentParts = currentName.split(/\s+/).filter(p => p.length > 1);
      const targetParts = t.split(/\s+/).filter(p => p.length > 1);
      if (currentParts.length >= 2 && targetParts.length >= 2) {
        const matchesAllCurrent = currentParts.every(part => targetParts.includes(part));
        const matchesAllTarget = targetParts.every(part => currentParts.includes(part));
        if (matchesAllCurrent || matchesAllTarget) return true;
      }
      return false;
    };

    return items
      .filter(item => {
        if (!item || isExternalRecord(item)) return false;

        // Prevent cross-team items even if an SR name loosely matches
        const itemTeam = getRecordTeamId(item, allUsers, allTasks);
        if (srTeamId && itemTeam && itemTeam !== srTeamId) return false;

        // Direct assignment check: ONLY user's own items!
        const isMyItem = Boolean(
          (item.assignedSrId && userIds.has(String(item.assignedSrId))) ||
          (item.pocId && userIds.has(String(item.pocId))) ||
          (item.createdById && userIds.has(String(item.createdById))) ||
          [item.assignedSrEmail, item.createdByEmail, item.creatorEmail].some(email =>
            email && currentEmail && String(email).toLowerCase().trim() === currentEmail
          ) ||
          isNameMatch(item.assignedSrName) ||
          isNameMatch(item.recruiterName) ||
          isNameMatch(item.creatorName) ||
          isNameMatch(item.createdByName)
        );

        return isMyItem;
      })
      .map(item => sanitizeForIdentityPrivacy(item, currentRole));
  }

  // 6. TSM: Operational scope
  if (currentRole === 'tsm') {
    return items;
  }

  // 7. External User (e.g. Manpatel):
  // Can ONLY see external tasks/feedbacks belonging strictly to the external workflow! Internal tasks must NEVER leak!
  if (currentRole === 'external_user') {
    return items.filter(item => isExternalRecord(item));
  }

  return [];
};

// Maps a Task record to standard Interview schema for pipeline display & stages
export const mapTaskToInterview = (t, feedbacks = []) => {
  if (!t) return null;
  const fb = (feedbacks || []).find(f => f.taskId === t.id || f.id === `fb-task-${t.id}` || f.id === `fb-${t.id}`);
  const hasSubmittedFeedback = Boolean(
    fb?.feedbackSubmitted ||
    fb?.candidateFeedback?.submitted ||
    (fb?.candidateFeedback?.performanceRating != null && Number(fb?.candidateFeedback?.performanceRating) > 0) ||
    (fb?.candidateFeedback?.rating != null && Number(fb?.candidateFeedback?.rating) > 0)
  );

  let status = 'Scheduled';
  const outcome = t.interviewOutcome || fb?.marketingReview?.decision || fb?.candidateFeedback?.decision;

  if (t.interviewStatus) {
    if (t.interviewStatus === 'Interview Completed') {
      status = hasSubmittedFeedback ? 'Interview Completed - Feedback Received' : 'Interview Completed - Feedback Pending';
    } else if (t.interviewStatus === 'Feedback Pending') {
      status = 'Interview Completed - Feedback Pending';
    } else if (t.interviewStatus === 'Rescheduled' || t.interviewStatus === 'Reschedule') {
      status = 'Interview Rescheduled';
    } else {
      status = t.interviewStatus;
    }
  } else if (outcome === 'Cleared' || outcome === 'Passed' || outcome === 'Moved to Next Round' || outcome === 'Offer Received' || outcome === 'Selected' || t.status === 'Cleared') {
    status = 'Cleared';
  } else if (outcome === 'Failed' || outcome === 'Rejected' || t.status === 'Rejected') {
    status = 'Rejected';
  } else if (outcome === 'Hold' || outcome === 'On Hold' || t.status === 'Hold') {
    status = 'Hold';
  } else if (t.status === 'Reschedule' || t.status === 'Rescheduled' || t.status === 'Interview Rescheduled') {
    status = 'Interview Rescheduled';
  } else if (t.status === 'Done' || t.status === 'Completed') {
    status = hasSubmittedFeedback ? 'Interview Completed - Feedback Received' : 'Interview Completed - Feedback Pending';
  } else if (t.status === 'Cancel' || t.status === 'Not Possible') {
    status = 'Rejected';
  } else {
    status = 'Scheduled';
  }

  let date = t.date || t.dueDate || '';
  let time = 'EST';
  if (t.interviewDateTime) {
    try {
      const dt = new Date(t.interviewDateTime);
      if (!isNaN(dt.getTime())) {
        date = t.interviewDateTime.slice(0, 10);
        time = t.interviewDateTime.slice(11, 16);
      }
    } catch (e) {}
  }

  return {
    id: t.id,
    taskId: t.id,
    candidateId: t.candidateId || `CND-${t.id}`,
    candidateName: t.candidateName || t.title?.split('—')?.[0]?.trim() || 'Candidate',
    position: t.position || '',
    company: t.companyName || t.company || '',
    companyName: t.companyName || t.company || '',
    date,
    time,
    interviewDateTime: t.interviewDateTime,
    interviewOutcome: outcome || null,
    outcomeAuditTrail: t.outcomeAuditTrail || [],
    status,
    teamId: t.teamId,
    teamName: t.teamName,
    teamLeadId: t.teamLeadId,
    assignedSrId: t.assignedSrId,
    assignedSrName: t.assignedSrName,
    assignedSrEmail: t.assignedSrEmail,
    pocId: t.pocId || t.assignedSrId,
    recruiterName: t.assignedSrName || t.recruiterName,
    assigneeId: t.assigneeId,
    interviewerId: t.assigneeId,
    techPerson: t.techPerson,
    techSupport: t.techPerson,
    techSupportId: t.assigneeId,
    codeName: t.codeName,
    employeeName: t.techPerson,
    feedback: fb,
    feedbackSubmitted: hasSubmittedFeedback,
    createdById: t.createdById,
  };
};

export const anonymizeInterview = (interview) => ({
  ...interview,
  candidateName: interview.candidateName,
  candidateId: interview.candidateId,
});

export const getUserById = (id, users = USERS) => users.find(u => u.id === id);

// ----------------- MILESTONE 2: EST TIMING & URGENCY HELPERS -----------------
export const INTERVIEW_OUTCOMES = [
  'Selected',
  'Rejected',
  'On Hold',
  'Next Round',
  'No Show',
  'Offer Released',
  'Joined',
  'Passed',
  'Failed',
  'Moved to Next Round',
  'Offer Received'
];

export function getInterviewTimingMeta(interviewDateTime) {
  if (!interviewDateTime) {
    return { isUrgent: false, isElevated: false, minutesUntil: null, estString: '', urgencyLabel: '', urgencyBadge: 'normal' };
  }

  const target = new Date(interviewDateTime);
  if (isNaN(target.getTime())) {
    return { isUrgent: false, isElevated: false, minutesUntil: null, estString: interviewDateTime, urgencyLabel: '', urgencyBadge: 'normal' };
  }

  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const diffMinutes = Math.round(diffMs / (1000 * 60));

  // Format in EST (Eastern Standard Time)
  const estString = target.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }) + ' EST';

  if (diffMinutes >= 0 && diffMinutes <= 30) {
    return {
      isUrgent: true,
      isElevated: true,
      minutesUntil: diffMinutes,
      estString,
      estFormatted: estString,
      urgencyLabel: `🚨 URGENT (Starts in ${diffMinutes}m)`,
      urgencyBadge: 'urgent',
    };
  } else if (diffMinutes > 30 && diffMinutes <= 60) {
    return {
      isUrgent: false,
      isElevated: true,
      minutesUntil: diffMinutes,
      estString,
      estFormatted: estString,
      urgencyLabel: `⚡ Elevated Priority (In ${diffMinutes}m)`,
      urgencyBadge: 'elevated',
    };
  } else {
    return {
      isUrgent: false,
      isElevated: false,
      minutesUntil: diffMinutes,
      estString,
      estFormatted: estString,
      urgencyLabel: diffMinutes < 0 ? `Concluded (${estString})` : estString,
      urgencyBadge: 'normal',
    };
  }
}

/**
 * Task Schedule Metadata Extractor
 * Identifies:
 * - Tier 1: Upcoming Tasks (Active/Pending/In Progress scheduled for today or future, nearest first)
 * - Tier 2: Overdue Incomplete Tasks (Active tasks whose scheduled date has passed)
 * - Tier 3: Completed Tasks (Done/Completed/Cleared/etc.)
 * - Tier 4: Cancelled / Not Possible / Undated
 */
export function getTaskScheduleMeta(task, now = new Date()) {
  if (!task) return { tier: 4, timestamp: 0, dateStr: '', statusCategory: 'unknown', isUrgent: false, isElevated: false };

  const statusRaw = (task.status || '').trim().toLowerCase();
  const outcomeRaw = (task.interviewOutcome || '').trim().toLowerCase();

  const isCancelled = ['cancel', 'cancelled', 'not possible', 'not_possible'].includes(statusRaw) ||
    ['cancel', 'cancelled', 'not possible'].includes(outcomeRaw);

  const isCompleted = !isCancelled && (
    ['done', 'completed', 'cleared', 'rejected', 'hold', 'offer released', 'joined'].includes(statusRaw) ||
    ['done', 'completed', 'cleared', 'rejected', 'hold', 'offer released', 'joined'].includes(outcomeRaw)
  );

  const isIncomplete = !isCancelled && !isCompleted;

  // Extract scheduled date/time string with priority: rescheduledDateTime > interviewDateTime > dueDate > date
  let rawDate = task.rescheduledDateTime || task.interviewDateTime || task.dueDate || task.date || '';
  if (typeof rawDate !== 'string') rawDate = String(rawDate || '');
  rawDate = rawDate.trim();

  // Normalize separators like "2026 10 28" or "2026/10/28" -> "2026-10-28"
  let normalized = rawDate;
  const match = rawDate.match(/^(\d{4})[\s/-](\d{1,2})[\s/-](\d{1,2})(.*)$/);
  if (match) {
    const y = match[1];
    const m = match[2].padStart(2, '0');
    const d = match[3].padStart(2, '0');
    const rest = match[4] ? match[4].trim() : '';
    normalized = `${y}-${m}-${d}${rest ? (rest.startsWith('T') || rest.startsWith(' ') ? rest : ' ' + rest) : ''}`;
  }

  let dateStr = '';
  let timestamp = null;

  if (normalized) {
    if (normalized.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(normalized)) {
      dateStr = normalized.slice(0, 10);
    }
    const dObj = new Date(normalized);
    if (!isNaN(dObj.getTime())) {
      timestamp = dObj.getTime();
      if (!dateStr) {
        dateStr = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')}`;
      }
    } else if (dateStr) {
      const [year, month, day] = dateStr.split('-').map(Number);
      timestamp = new Date(year, month - 1, day, 0, 0, 0).getTime();
    }
  }

  // Today's date string in local timezone
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  let tier = 4;
  let statusCategory = 'cancelled';

  if (isCancelled) {
    tier = 4;
    statusCategory = 'cancelled';
  } else if (isCompleted) {
    tier = 3;
    statusCategory = 'completed';
  } else if (isIncomplete) {
    if (!dateStr || !timestamp) {
      tier = 4;
      statusCategory = 'undated';
    } else if (dateStr >= todayStr) {
      tier = 1;
      statusCategory = 'upcoming';
    } else {
      tier = 2;
      statusCategory = 'overdue';
    }
  }

  const isUrgent = tier === 1 && timestamp && (timestamp - now.getTime() >= 0 && timestamp - now.getTime() <= 30 * 60 * 1000);
  const isElevated = tier === 1 && timestamp && (timestamp - now.getTime() > 30 * 60 * 1000 && timestamp - now.getTime() <= 60 * 60 * 1000);

  return {
    tier,
    timestamp: timestamp || 0,
    dateStr,
    statusCategory,
    isUrgent: Boolean(isUrgent),
    isElevated: Boolean(isElevated),
  };
}

/**
 * Global Task Panel Sorting & Upcoming Task Prioritization
 * Respects 4-Tier Hierarchy:
 * 1. Upcoming Tasks (Today & Future, nearest date/time ascending)
 * 2. Overdue Incomplete Tasks (Past due active, most recent overdue first)
 * 3. Completed Tasks (Done/Completed, newest first, older historical lower)
 * 4. Cancelled / Not Possible / Undated Tasks (at the bottom)
 */
export function sortTasksByInterviewPriority(tasks = [], now = new Date()) {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];

  const metaMap = new Map();
  tasks.forEach(t => {
    metaMap.set(t, getTaskScheduleMeta(t, now));
  });

  return [...tasks].sort((a, b) => {
    const metaA = metaMap.get(a);
    const metaB = metaMap.get(b);

    // Primary rule: Tier separation
    if (metaA.tier !== metaB.tier) {
      return metaA.tier - metaB.tier;
    }

    // Tier 1: Upcoming Tasks — Ascending chronological (nearest upcoming interview first)
    if (metaA.tier === 1) {
      if (metaA.isUrgent && !metaB.isUrgent) return -1;
      if (!metaA.isUrgent && metaB.isUrgent) return 1;
      if (metaA.isElevated && !metaB.isElevated) return -1;
      if (!metaA.isElevated && metaB.isElevated) return 1;

      if (metaA.timestamp !== metaB.timestamp) {
        return metaA.timestamp - metaB.timestamp;
      }
      return (a.id || '').localeCompare(b.id || '');
    }

    // Tier 2: Overdue Incomplete Tasks — Most recent overdue date first (yesterday before last week)
    if (metaA.tier === 2) {
      if (metaA.timestamp !== metaB.timestamp) {
        return metaB.timestamp - metaA.timestamp;
      }
      return (a.id || '').localeCompare(b.id || '');
    }

    // Tier 3: Completed Tasks — Most recently completed first
    if (metaA.tier === 3) {
      if (metaA.timestamp !== metaB.timestamp) {
        return metaB.timestamp - metaA.timestamp;
      }
      return (a.id || '').localeCompare(b.id || '');
    }

    // Tier 4: Cancelled / Undated — Descending date or ID
    if (metaA.timestamp !== metaB.timestamp) {
      return metaB.timestamp - metaA.timestamp;
    }
    return (a.id || '').localeCompare(b.id || '');
  });
}

// ----------------- MILESTONE 7: SMART TSE RECOMMENDATIONS -----------------
export function getSmartTseRecommendations(candidateName, allTasks = [], allFeedbacks = [], tseUsers = []) {
  const cLower = (candidateName || '').trim().toLowerCase();

  // Find candidate's past interview tasks & feedback if candidateName provided
  const pastCandidateTasks = cLower
    ? allTasks.filter(t => (t.candidateName || '').toLowerCase() === cLower)
    : [];
  const pastCandidateFeedbacks = cLower
    ? allFeedbacks.filter(f => (f.candidateName || '').toLowerCase() === cLower)
    : [];

  return (tseUsers || []).map(tse => {
    const rawCodeName = tse.codeName || getTseCodeName(tse.name) || tse.name;
    const rawRealName = getTseRealName(tse.id) || getTseRealName(rawCodeName) || getTseRealName(tse.name) || (tse.role === 'tse' ? tse.name : rawCodeName);
    const officialId = tse.empId || TSE_IDS[rawCodeName] || TSE_IDS[rawRealName] || TSE_IDS[tse.id] || getTseId(rawCodeName);

    const tseTasks = allTasks.filter(t =>
      t.assigneeId === tse.id ||
      (t.techPerson && t.techPerson.toLowerCase() === tse.name.toLowerCase()) ||
      (t.codeName && t.codeName.toLowerCase() === rawCodeName.toLowerCase()) ||
      (t.techPersonId && t.techPersonId === officialId)
    );
    const activeTasksCount = tseTasks.filter(t => t.status === 'In Progress' || t.status === 'Pending').length;

    // Check past feedback for this TSE with this specific candidate
    const priorFeedback = pastCandidateFeedbacks.find(f =>
      (f.techSupportId && (f.techSupportId === tse.id || f.techSupportId === officialId)) ||
      (f.techSupport && f.techSupport.toLowerCase() === rawCodeName.toLowerCase()) ||
      (f.employeeName && f.employeeName.toLowerCase() === rawRealName.toLowerCase())
    );

    const priorRating = priorFeedback?.candidateFeedback?.performanceRating ||
                        priorFeedback?.candidateFeedback?.experienceRating ||
                        priorFeedback?.marketingReview?.overallRating;
    const priorComment = priorFeedback?.candidateFeedback?.comments || priorFeedback?.marketingReview?.feedbackRemarks;

    let score = 50; // base score
    let isRecommended = true;
    let isWarning = false;
    let bestRationale = '';
    let feedbackRationale = '';

    // KA BEST: Capacity, Workload & Readiness
    if (activeTasksCount === 0) {
      score += 35;
      bestRationale = 'Optimal Capacity • 0 active tasks in queue • Ready for immediate session';
    } else if (activeTasksCount === 1) {
      score += 25;
      bestRationale = 'Low Workload • 1 active task • High availability and focus';
    } else if (activeTasksCount <= 3) {
      score += 15;
      bestRationale = `Balanced Workload • ${activeTasksCount} active tasks • Active on schedule`;
    } else if (activeTasksCount <= 5) {
      score -= 10;
      bestRationale = `Moderate Workload • ${activeTasksCount} active tasks in progress`;
    } else {
      score -= 30;
      bestRationale = `High Workload • ${activeTasksCount} active tasks • May require schedule coordination`;
      if (!priorRating) isRecommended = false;
    }

    // AS PER FEEDBACK: Candidate prior history & ratings
    if (priorRating != null && Number(priorRating) > 0) {
      const numRating = Number(priorRating);
      if (numRating >= 4.0) {
        score += 45;
        feedbackRationale = `⭐ Candidate gave ${numRating}/5.0 in prior round${priorComment ? ` — "${priorComment.slice(0, 60)}..."` : ' (Strong candidate feedback)'}`;
      } else if (numRating <= 3.0) {
        score -= 55;
        isRecommended = false;
        isWarning = true;
        feedbackRationale = `⚠️ Low Rating (${numRating}/5.0) in past round with this candidate${priorComment ? ` — "${priorComment.slice(0, 60)}..."` : ''}`;
      } else {
        feedbackRationale = `Candidate previously evaluated: ${numRating}/5.0 (Satisfactory performance)`;
      }
    } else if (pastCandidateTasks.length > 0) {
      feedbackRationale = 'Prior rounds completed with candidate • No negative feedback logged';
    } else {
      feedbackRationale = 'No prior interactions with this candidate • Excellent overall track record across technical rounds';
    }

    return {
      tse,
      tseId: tse.id,
      codeName: rawCodeName,
      realName: rawRealName,
      officialId,
      score,
      isRecommended: isRecommended && !isWarning,
      isWarning,
      activeTasksCount,
      bestRationale,
      feedbackRationale,
      priorRating: priorRating || null,
      message: `${bestRationale} • ${feedbackRationale}`,
      tseName: rawCodeName,
    };
  }).sort((a, b) => b.score - a.score);
}

// ----------------- REAL-TIME TSE AVAILABILITY ENGINE -----------------
export function parseDurationMinutes(durationStr) {
  if (!durationStr) return 30;
  const s = String(durationStr).toLowerCase().trim();
  if (s.includes('hr') || s.includes('hour')) {
    const num = parseFloat(s) || 1;
    return Math.round(num * 60);
  }
  const match = s.match(/\d+/);
  return match ? parseInt(match[0], 10) : 30;
}

export function checkTseAvailability(tseId, interviewDateTime, duration, allTasks = [], excludeTaskId = null) {
  if (!tseId || !interviewDateTime) {
    return { available: true, conflicts: [] };
  }

  const requestedStart = new Date(interviewDateTime).getTime();
  if (isNaN(requestedStart)) {
    return { available: true, conflicts: [] };
  }

  const durMins = parseDurationMinutes(duration);
  const requestedEnd = requestedStart + durMins * 60000;

  const conflicts = [];

  for (const t of allTasks) {
    if (excludeTaskId && t.id === excludeTaskId) continue;
    if (t.status === 'Cancelled') continue;
    if (!t.interviewDateTime) continue;

    // Match by assigneeId or techPerson or codeName
    const isThisTse = t.assigneeId === tseId ||
      (t.techPerson && t.techPerson.toLowerCase() === tseId.toLowerCase()) ||
      (t.codeName && t.codeName.toLowerCase() === tseId.toLowerCase());

    if (!isThisTse) continue;

    const existingStart = new Date(t.interviewDateTime).getTime();
    if (isNaN(existingStart)) continue;

    const existingDurMins = parseDurationMinutes(t.duration);
    const existingEnd = existingStart + existingDurMins * 60000;

    // Time Overlap Formula: existing_start < requested_end && existing_end > requested_start
    if (existingStart < requestedEnd && existingEnd > requestedStart) {
      const startEst = new Date(existingStart).toLocaleTimeString('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      const endEst = new Date(existingEnd).toLocaleTimeString('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });

      conflicts.push({
        taskId: t.id,
        candidateName: t.candidateName || t.title || 'Candidate',
        interviewDateTime: t.interviewDateTime,
        duration: t.duration || '30 mins',
        companyName: t.companyName || '',
        status: t.status,
        timeWindowFormatted: `${startEst} – ${endEst} EST`,
      });
    }
  }

  return {
    available: conflicts.length === 0,
    conflicts,
  };
}

// Mirage Stealth Mode display helpers (display-only masking; persisted DB records stay untouched)
export function formatDisplayTaskType(taskType, mirageStealthActive = false) {
  if (!taskType) return mirageStealthActive ? 'Mock Interview' : 'Interview';
  if (mirageStealthActive && String(taskType).trim().toLowerCase() === 'interview') {
    return 'Mock Interview';
  }
  return taskType;
}

export function formatInterviewText(text, mirageStealthActive = false) {
  if (!text || !mirageStealthActive) return text || '';
  return String(text)
    .replace(/\b(Mock\s+)?Interviews\b/g, 'Mock Interviews')
    .replace(/\b(Mock\s+)?Interview\b/g, 'Mock Interview')
    .replace(/\b(mock\s+)?interviews\b/g, 'mock interviews')
    .replace(/\b(mock\s+)?interview\b/g, 'mock interview');
}

export function formatDisplayTaskTitle(task, mirageStealthActive = false) {
  if (!task) return '';
  if (!mirageStealthActive) return task.title || task.candidateName || '';
  const cand = task.candidateName || (task.title ? String(task.title).split(/\s*[—•]\s*/)[0].trim() : '');
  const typeLabel = formatDisplayTaskType(task.taskType || task.category || 'Interview', true);
  if (cand) return `${cand} — ${typeLabel}`;
  return formatInterviewText(task.title || '', true);
}
