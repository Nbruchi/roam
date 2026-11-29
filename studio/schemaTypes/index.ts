import {bookingSettings} from './documents/booking-settings'
import {cancellationPolicy} from './documents/cancellation-policy'
import {host} from './documents/host'
import {policy} from './documents/policy'
import {property} from './documents/property'

export const schemaTypes = [property, host, cancellationPolicy, policy, bookingSettings]

export const SINGLETON_TYPES = new Set(['bookingSettings'])
