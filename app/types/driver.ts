// Driver & Fleet Type Definitions

export interface Zone {
  id: string
  name: string
  color?: string
}

/** One entry of a driver's coverage list — primary first, then by name. */
export interface DriverZone extends Zone {
  isPrimary: boolean
}

/** Backend cap on zones per driver (service rejects more with a 400). */
export const MAX_DRIVER_ZONES = 30

export interface DriverUser {
  name?: string
  email?: string
}

export interface AssignedTruck {
  truckId: string
  plateNumber: string
}

export interface DriverPeriodEarnings {
  periodMonth?: string
  binsAssigned?: number
  binsCompleted?: number
  currentEarnings?: number
  projectedSalary?: number
  pendingBonuses?: number
  pendingDeductions?: number
}

export interface Driver {
  id: string
  name?: string
  email?: string
  phoneNumber?: string
  user?: DriverUser
  licenseNumber?: string
  licenseExpiry?: string
  zone?: Zone
  zoneId?: string
  zones?: DriverZone[]
  status: 'active' | 'inactive' | 'on_leave' | 'on-route' | 'online'
  assignedTruck?: AssignedTruck | null
  assignedPickups?: number
  totalTrips?: number
  binsPickedUp?: number
  binsAssigned?: number
  binsCompleted?: number
  currentEarnings?: number
  earnings?: number
  incomplete?: number
  deductionAmt?: number
  completed?: number
  total?: number
  stats?: {
    periodEarnings?: DriverPeriodEarnings
    todayPickups?: number
    thisWeekPickups?: number
    completionRate?: number | string
    avgTimePerStop?: number | string
  }
}

export interface CreateDriverPayload {
  email: string
  name: string
  phoneNumber: string
  licenseNumber?: string
  licenseExpiry?: string
  zoneId?: string
  /** Replace-all zone list; first entry becomes primary unless zoneId is also sent. */
  zoneIds?: string[]
  status?: string
  perTripRate: number
  expectedTripsPerMonth: number
  minimumFillRate: number
  paymentFrequency: 'weekly' | 'bi_weekly' | 'monthly'
}

export interface UpdateDriverPayload {
  email?: string
  name?: string
  phoneNumber?: string
  licenseNumber?: string
  licenseExpiry?: string
  zoneId?: string | null
  /** Replace-all zone list. Omit to leave zones untouched; send [] to clear them. */
  zoneIds?: string[]
  status?: string
}

export interface TruckDriver {
  id: string
  name?: string
}

/** Truck detail view — adds the display-only fields returned by the detail endpoint. */
export type TruckDetail = Omit<Truck, 'year'> & {
  year?: number | string
  lastService?: string
  nextServiceDue?: string
  totalPickups?: number | string
  currentLocation?: string
  lastDriverPhone?: string
  lastDriverZone?: string
  lastDriverDate?: string
}

/** Raw maintenance record as returned by the truck maintenance endpoints. */
export interface MaintenanceRecord {
  id: string
  scheduledDate?: string
  maintenanceType?: string
  serviceCentre?: string
  actualCost?: string
  estimatedCost?: string
  status?: string
  notes?: string
}

/** Normalized maintenance row used for rendering the history table locally. */
export interface MaintenanceRow {
  id: string
  date: string
  type: string
  technician: string
  cost: string
  status: string
  notes: string
}

export interface Truck {
  id: string
  truckId: string
  plateNumber: string
  vinNumber?: string
  make?: string
  model?: string
  year?: number
  capacity?: string
  status: 'active' | 'maintenance' | 'inactive'
  assignedDriver?: TruckDriver | null
  lastGpsUpdate?: string
  gpsDeviceId?: string
  registrationExpiry?: string
  notes?: string
}

export interface DriverTracking {
  driverId: string
  lng: number
  lat: number
  accuracy: number
  speed: number
  heading: number
  recordedAt: string
  isOnline: boolean
}

export interface CreateTruckPayload {
  truckId: string
  plateNumber: string
  vinNumber: string
  make: string
  model: string
  year: number
  capacity: string
  status: string
  gpsDeviceId?: string
  registrationExpiry: string
  notes?: string
}
