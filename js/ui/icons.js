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
