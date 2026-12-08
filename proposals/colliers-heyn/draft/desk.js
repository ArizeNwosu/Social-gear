/* Listing finder: filters the rows already in the page by area, and marks listings whose listed range covers
   the square feet typed. Without script every row shows. */
(function () {
  const form = document.getElementById('finder-form');
  const sf = document.getElementById('sf');
  const count = document.getElementById('count');
  const rows = [...document.querySelectorAll('#rows tr')];
  if (!form || !sf || !rows.length) return;
  const fmt = (n) => n.toLocaleString('en-US');
  function update() {
    const area = (form.querySelector('input[name="area"]:checked') || {}).value || 'all';
    const need = parseInt(String(sf.value).replace(/[^0-9]/g, ''), 10);
    let shown = 0, fit = 0;
    rows.forEach((r) => {
      const inArea = area === 'all' || r.dataset.area === area;
      const min = Number(r.dataset.min), max = Number(r.dataset.max);
      const fits = need > 0 && r.dataset.min !== '' && need >= min && need <= max;
      r.hidden = !inArea || (need > 0 && !fits);
      r.dataset.fit = String(fits && inArea);
      if (!r.hidden) shown++;
      if (fits && inArea) fit++;
    });
    const where = area === 'all' ? 'in all areas' : 'in ' + form.querySelector('input[name="area"]:checked + label').textContent;
    count.textContent = need > 0
      ? (fit ? `${fit} listing${fit === 1 ? '' : 's'} ${where} list a range that covers ${fmt(need)} SF.` : `No listing ${where} lists a range that covers ${fmt(need)} SF. Nora takes the requirement for the team.`)
      : `${shown} listing${shown === 1 ? '' : 's'} ${where}.`;
  }
  form.addEventListener('change', update);
  sf.addEventListener('input', update);
  update();
})();
