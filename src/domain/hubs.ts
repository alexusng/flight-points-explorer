import { airportName } from './airports'

/** Airports in each region, and the hubs to try for it, best first. */
const REGIONS: { airports: string; hubs: string }[] = [
  { airports: 'BKK BLR BOM CEB CNX CTS DAD DEL DPS FUK HAN HKG HKT HND ICN KIX KUL MLE MNL NRT OKA PEK PNH PQC PVG SGN SIN TPE', hubs: 'HKG NRT TPE SIN ICN HND BKK DOH IST' },
  { airports: 'AMS ARN ATH BCN BER BRU BUD CDG CPH DUB DUS EDI FCO FRA GVA HEL IST JTR KEF LHR LGW LIS MAD MAN MUC MXP NAP NCE OPO ORY OSL PRG VCE VIE WAW ZRH', hubs: 'LHR CDG AMS MAD FRA DUB LIS IST' },
  { airports: 'AMM AUH CAI CMN CPT DOH DXB JNB NBO RAK RUH TLV', hubs: 'DOH IST CDG LHR AMS DXB FRA' },
  { airports: 'AKL BNE CHC MEL NAN PER PPT SYD', hubs: 'SYD AKL HND SIN BNE NAN' },
  { airports: 'AUA BGI CUN GDL HAV LIR MBJ MEX NAS PLS PTY PUJ PVR SJD SJO SXM BOG CTG EZE GIG GRU LIM MDE SCL UIO', hubs: 'MIA PTY MEX BOG GRU ATL' },
]
const ELSEWHERE = 'JFK LAX ATL DFW DEN SEA SFO'
const GATEWAYS = 'JFK LAX SFO SEA MIA YYZ'
const DEFAULT_COUNT = 4
export const MAX_HUBS = 6

const regionOf = (code: string) => REGIONS.find(({ airports }) => airports.split(' ').includes(code))

/** Hubs near the far end of the trip. `options` also has places to start a long flight from. */
export function hubsFor(origin: string, destination: string): { suggested: string[]; options: string[] } {
  const near = (regionOf(destination) ?? regionOf(origin))?.hubs ?? ELSEWHERE
  const options = [...new Set(`${near} ${GATEWAYS}`.split(' '))].filter((code) => code !== origin && code !== destination)
  return { suggested: options.slice(0, DEFAULT_COUNT), options }
}

export const airportLabel = (code: string) => (airportName(code) ? `${airportName(code)} (${code})` : code)
