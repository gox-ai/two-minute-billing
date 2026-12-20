/** Ask the rail to read its badge counts again, when a count moved without a navigation. */
export const NAV_COUNTS_EVENT = "tmb:nav-counts";
export const refreshNavCounts = () => window.dispatchEvent(new Event(NAV_COUNTS_EVENT));
