import 'vue-router'

export {}

declare module 'vue-router' {
  interface RouteMeta {
    /** Rail item that stays highlighted. */
    section?: 'sell' | 'tables' | 'orders' | 'shift' | 'more'
    /** Selling screens: the drawer shift must be open. */
    needsShift?: boolean
    /** Screens a waiter may use. */
    waiter?: boolean
  }
}
