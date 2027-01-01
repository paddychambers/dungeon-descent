const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  jump: svg('<path d="M5 13l7-7 7 7M5 19l7-7 7 7"/>'),
  melee: svg('<path d="M20 4l-1 5-9 9-4-4 9-9zM8 20l-4-4M4 20l2.5-2.5"/>'),
  reload: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.8 3.4v4.4h-4.4"/>'),
  swap: svg('<path d="M4 8.5h14M14.5 5L18 8.5 14.5 12M20 15.500H6M9.500 12L6 15.500 9.500 19"/>'),
  fire: svg('<circle cx="12" cy="12" r="6.500"/><path d="M12 2.500v5M12 16.500v5M2.500 12h5M16.500 12h5"/>'),
};
export const PERK_ICONS = {
  thunderclap: svg('<circle cx="12" cy="12" r="3"/><path d="M12 5.500a6.500 6.500 0 0 1 6.500 6.500M12 18.500A6.500 6.500 0 0 1 5.500 12M12 2a10 10 0 0 1 10 10M12 22A10 10 0 0 1 2 12"/>'),
  stormchain: svg('<path d="M13 2L6 13h5l-1.500 9L18 10h-5.500z"/>'),
  restless: svg('<path d="M3 4l8 14 4-8 6 4M21 14l-4.200.6M21 14l-1.700-3.900M2 21h20"/>'),
  lastrites: svg('<path d="M12 2l2.200 5.600L20 5l-2.300 5.500L23 13l-5.700 1.300L19 20l-5-3.200L11 22l-1.200-5.400L4 18l2.800-4.900L2 10l5.600-.6L7 4l4 3.700z"/>'),
  deathwish: svg('<path d="M5 14.500A8 8 0 1 1 19 14.500V18h-3v3H8v-3H5zM9 11v1.500M15 11v1.500M11 21v-2.500M13 21v-2.500"/>'),
};
export const COIN = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#b8741a"/><circle cx="12" cy="12" r="8.6" fill="#ffcf5a"/><path d="M12 6.500l4 5.500-4 5.500-4-5.500z" fill="#b8741a"/></svg>';
export const POWER_ICONS = {
  vitality: svg('<path d="M12 20.500S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.700a4.600 4.600 0 0 1 8.500 2.600c0 6.200-8.500 11.200-8.500 11.200zM12 10v5M9.500 12.500h5"/>'),
  lead: svg('<path d="M9 21V9.500C9 6 10.500 3.500 12 2c1.500 1.500 3 4 3 7.500V21zM9 17h6M9 10h6"/>'),
  hands: svg('<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.800 3.400v4.400h-4.400M12.800 8l-2.600 4.300h3.600L11.200 16.500"/>'),
  boots: svg('<path d="M8 3h6v8.500l5.500 2.700c1 .5 1.500 1.300 1.500 2.300V19H8zM8 15.500h4M2 7h3M1.500 11H5M2 15h3"/>'),
  magnet: svg('<path d="M5 3h4.500v9a2.500 2.500 0 0 0 5 0V3H19v9a7 7 0 0 1-14 0zM5 7.500h4.500M14.500 7.500H19"/>'),
  wind: svg('<path d="M12 21V8.500M6.500 13.500L12 8l5.500 5.500M4 21h16M12 2v2.500M4.900 5l1.700 1.700M19.100 5l-1.700 1.700"/>'),
};
