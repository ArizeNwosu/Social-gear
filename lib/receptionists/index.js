// Registry of AI receptionist demos. To add a business: create lib/receptionists/<slug>.js (facts, persona,
// intake, summary fields), register it here, and add a page in /proposals with data-business="<slug>".
module.exports = {
  'conejo-chamber': require('./conejo-chamber'),
  'stone-supply-co': require('./stone-supply-co')
};
