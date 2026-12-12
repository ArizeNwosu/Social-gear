// Registry of AI receptionist demos. To add a business: create lib/receptionists/<slug>.js (facts, persona,
// intake, summary fields), register it here, and add a page in /proposals with data-business="<slug>".
module.exports = {
  'conejo-chamber': require('./conejo-chamber'),
  'stone-supply-co': require('./stone-supply-co'),
  'dynamic-in-home-care': require('./dynamic-in-home-care'),
  'omnia-recovery': require('./omnia-recovery'),
  'mainstreet-mortgage': require('./mainstreet-mortgage'),
  'state-farm-giambi': require('./state-farm-giambi'),
  'farmers-lavinthal': require('./farmers-lavinthal'),
  'wevino': require('./wevino'),
  'divine-agape': require('./divine-agape'),
  'royalty-tree-services': require('./royalty-tree-services'),
  'jsl-mastery-paving': require('./jsl-mastery-paving'),
  'colliers-heyn': require('./colliers-heyn'),
  // Website-trained, with pages on screen (define.js). After editing one, run: node scripts/build-receptionist-pages.js
  'rincon-property-management': require('./rincon-property-management'),
  'westside-property-management': require('./westside-property-management'),
  'jd-management': require('./jd-management'),
  'wsr-property-management': require('./wsr-property-management'),
  'harland-property-management': require('./harland-property-management'),
  'hcm-property-management': require('./hcm-property-management'),
  'beach-cities-management': require('./beach-cities-management'),
  'sacramento-delta': require('./sacramento-delta'),
  'rpm-platinum': require('./rpm-platinum'),
  'black-and-cherry': require('./black-and-cherry')
};
