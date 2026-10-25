import { arData } from './ar-data'
import { arUi } from './ar-ui'

/** English source string → Arabic. */
export const ar: Record<string, string> = { ...arData, ...arUi }
