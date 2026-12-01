// Which part of "My pack" to show when it opens, set by a click on one of the main menu's
// numbers ("14 new things" opens My pack with only the objects). Not part of the address on
// purpose: going to My pack any other way shows everything again.
import type { PackSection } from './scan';

export const packFocus = $state<{ section: PackSection | null; query: string }>({ section: null, query: '' });
