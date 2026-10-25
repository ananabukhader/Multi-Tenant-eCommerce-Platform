export const STORE_UPDATED_EVENT = 'souqly:store-updated'
export const announceStoreUpdated = () => window.dispatchEvent(new Event(STORE_UPDATED_EVENT))
