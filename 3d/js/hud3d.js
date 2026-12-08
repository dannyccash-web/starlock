/* Starlock 3D — the selected inventory item, shown large to the left of the open
   menu with its name and description. Selecting an item in the menu (which also
   equips it) shows it; deselecting it, switching tabs or closing the menu hides it. */
(() => {
  const menu = document.getElementById("game-menu");
  const panel = document.getElementById("item-inspect");
  const img = panel.querySelector(".ii-img"), name = panel.querySelector(".ii-name"), desc = panel.querySelector(".ii-desc");
  let shown = null;

  function update() {
    const id = Inventory.getEquipped();
    const invTab = menu.querySelector('.game-menu-tab[data-tab="inventory"]');
    const def = id && STARLOCK_DATA.ITEMS[id];
    const show = menu.classList.contains("open") && invTab && invTab.classList.contains("active") && def;
    panel.classList.toggle("show", !!show);
    if (!show) { shown = null; return; }
    if (shown === id) return;
    shown = id;
    img.style.backgroundImage = `url('${def.icon}')`;
    name.textContent = def.name;
    desc.textContent = "";
    Typewriter.type(desc, def.description || "", { speed: 12 });
  }

  document.addEventListener("inventory:change", () => setTimeout(update, 0));
  new MutationObserver(update).observe(menu, { attributes: true, attributeFilter: ["class"] });
  menu.querySelectorAll(".game-menu-tab").forEach((t) => t.addEventListener("click", () => setTimeout(update, 0)));
})();
