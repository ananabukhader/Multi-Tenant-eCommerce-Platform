import type { Customer } from '@/types'

/** The signed-in shopper for the demo. */
export const CURRENT_CUSTOMER_ID = 'cust-001'

export const customers: Customer[] = [
  { id: 'cust-001', name: 'Lina Haddad', email: 'lina.haddad@mail.com', phone: '+970 59 880 2211', city: 'Nablus', country: 'Palestine' },
  { id: 'cust-002', name: 'Karim Aziz', email: 'karim.aziz@mail.com', phone: '+962 79 441 2090', city: 'Amman', country: 'Jordan' },
  { id: 'cust-003', name: 'Dana Shami', email: 'dana.s@mail.com', phone: '+961 70 112 334', city: 'Beirut', country: 'Lebanon' },
  { id: 'cust-004', name: 'Tariq Hamdan', email: 'tariq.h@mail.com', phone: '+970 56 223 9087', city: 'Ramallah', country: 'Palestine' },
  { id: 'cust-005', name: 'Rana Yousef', email: 'rana.yousef@mail.com', phone: '+971 50 667 1209', city: 'Dubai', country: 'UAE' },
  { id: 'cust-006', name: 'Samir Daoud', email: 'samir.d@mail.com', phone: '+20 100 555 3412', city: 'Cairo', country: 'Egypt' },
  { id: 'cust-007', name: 'Layla Farah', email: 'layla.farah@mail.com', phone: '+970 59 773 4410', city: 'Hebron', country: 'Palestine' },
  { id: 'cust-008', name: 'Ziad Kanaan', email: 'ziad.k@mail.com', phone: '+962 77 210 6655', city: 'Irbid', country: 'Jordan' },
  { id: 'cust-009', name: 'Mira Salem', email: 'mira.salem@mail.com', phone: '+974 55 120 4433', city: 'Doha', country: 'Qatar' },
  { id: 'cust-010', name: 'Hadi Awad', email: 'hadi.awad@mail.com', phone: '+970 59 664 1023', city: 'Jenin', country: 'Palestine' },
  { id: 'cust-011', name: 'Yara Nassar', email: 'yara.n@mail.com', phone: '+961 3 556 781', city: 'Tripoli', country: 'Lebanon' },
  { id: 'cust-012', name: 'Fadi Issa', email: 'fadi.issa@mail.com', phone: '+970 2 274 3399', city: 'Bethlehem', country: 'Palestine' },
  { id: 'cust-013', name: 'Noor Jaber', email: 'noor.j@mail.com', phone: '+966 55 410 2290', city: 'Riyadh', country: 'Saudi Arabia' },
  { id: 'cust-014', name: 'Khaled Musa', email: 'khaled.musa@mail.com', phone: '+970 59 330 7781', city: 'Tulkarm', country: 'Palestine' },
]

export const streets = ['Al-Quds St 12', 'Rafidia Main Rd 45', 'King Hussein St 7', 'Hamra St 101', 'Sheikh Zayed Rd 220', 'Tahrir Sq 3', 'Ein Sara St 18', 'University St 9']
