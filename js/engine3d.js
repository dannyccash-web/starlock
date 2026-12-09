/* ============================================================
   STARLOCK - GAME ENGINE (3D)
   ------------------------------------------------------------
   Replaces the original 2D engine (archive/2d/js/engine.js) with the same public API
   (startRoom, showMessage, showPickupNotification, setFlag, hasFlag,
   registerCloseupController, setSaveHook, _state, _renderWall), the
   same game state and the same action handling, so js/scenes.js, the
   close-up controllers, inventory, save and ui modules are reused
   unchanged. Drawing is delegated to the 3D view (js/3d/main.js),
   which attaches itself with Engine._attachView(view).
   ============================================================ */
const Engine = (() => {
  const messageEl   = document.getElementById("message-bar");
  const closeupEl   = document.getElementById("closeup");
  const closeupImg  = document.getElementById("closeup-image");
  const closeupHs   = document.getElementById("closeup-hotspots");
  const closeupHtml = document.getElementById("closeup-html");
  const stageEl     = document.getElementById("stage");

  const state = { flags: new Set(), currentRoom: "cryo", currentWall: 0, activeCloseup: null, debug: false };

  /* In 3D a footlocker's contents stay inside when it opens, so you can look in;
     clicking the item takes it. The 2D rules hand the item over on opening, so
     that hand-over is caught here and the item waits in the chest instead
     (flag inchest_<item>; the 3D chest shows it until a takeFromChest action). */
  const IN_CHEST = { coded_message: "chest2_002", schematic_1: "chest4_004", metal_shears: "cryo_chest_combo" };
  let divert = null;
  const addToInventory = Inventory.addItem.bind(Inventory);
  Inventory.addItem = function (id) {
    if (id === divert || (IN_CHEST[id] === "cryo_chest_combo" && state.activeCloseup === "cryo_chest_combo")) {
      state.flags.add("inchest_" + id);
      return;
    }
    return addToInventory(id);
  };
  // remastered art for flat close-ups
  const CLOSEUP_ART = { cryo_chest_combo: "textures/ui/closeup_chest_combo.jpg" };

  let view = null;                 // the 3D view, attached once the module has loaded
  const pending = [];              // calls made before the view exists
  const withView = (fn) => (view ? fn(view) : pending.push(fn));
  function _attachView(v) { view = v; pending.splice(0).forEach((fn) => fn(v)); }

  let _saveHook = null;
  function setSaveHook(fn) { _saveHook = fn; }
  function _triggerSave() {
    if (view) { state.currentRoom = view.currentRoom(); state.currentWall = view.currentWall(); }
    if (_saveHook) _saveHook();
  }

  const hasFlag = (f) => state.flags.has(f);
  const setFlag = (f) => state.flags.add(f);
  const clearFlag = (f) => state.flags.delete(f);
  function check(cond) {
    if (!cond) return true;
    if (cond.all && !cond.all.every(hasFlag)) return false;
    if (cond.any && !cond.any.some(hasFlag)) return false;
    if (cond.none && cond.none.some(hasFlag)) return false;
    return true;
  }
  function visibleByFlags(obj) {
    return check({ all: obj.showIf?.all, any: obj.showIf?.any, none: obj.showIf?.none })
        && (!obj.hideIf || !check({ all: obj.hideIf?.all, any: obj.hideIf?.any, none: obj.hideIf?.none }));
  }

  /* ---------- Messages (typewritten, as in the 2D game) ---------- */
  let msgTimer = null;
  function showMessage(text, duration = 3500) {
    if (!text) return;
    messageEl.classList.add("show");
    clearTimeout(msgTimer);
    Typewriter.type(messageEl, text).then(() => {
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => messageEl.classList.remove("show"), duration);
    });
  }

  /* ---------- Actions (same semantics as the 2D engine) ---------- */
  function handleAction(hs) {
    const a = hs.action;
    if (!a) return;
    if (a.requires && Inventory.getEquipped() !== a.requires) {
      showMessage(a.requireMessage || "You need to equip the right item first.");
      return;
    }
    if (a.sound === "drawerOpen") GameAudio.playDrawerOpen();
    switch (a.type) {
      case "message":
        showMessage(a.message);
        break;
      case "setState": {
        (a.flags || []).forEach(setFlag);
        (a.clearFlags || []).forEach(clearFlag);
        if ([...(a.flags || []), ...(a.clearFlags || [])].some((f) => f === "cabinet_door_open")) GameAudio.playCabinetDoor();
        if (a.message) showMessage(a.message);
        renderActive();
        break;
      }
      case "pickup":
        if (IN_CHEST[a.item] === hs.id) divert = a.item;
        Inventory.addItem(a.item);
        divert = null;
        (a.flags || []).forEach(setFlag);
        if (a.message) showMessage(a.message);
        showPickupNotification(a.item);
        renderActive();
        break;
      case "useItem": {
        const eq = Inventory.getEquipped();
        const KEYCARD_IDS = ["keycard", "keycard_upgraded"];
        const isReader = (a.accepts || []).some((id) => KEYCARD_IDS.includes(id));
        if (isReader && eq && KEYCARD_IDS.includes(eq)) GameAudio.playKeycardSwipe();
        if (eq && (a.accepts || []).includes(eq)) {
          (a.onAccept?.flags || []).forEach(setFlag);
          if (a.onAccept?.addItem) { Inventory.addItem(a.onAccept.addItem); showPickupNotification(a.onAccept.addItem); }
          if (a.onAccept?.message) showMessage(a.onAccept.message);
          if (a.onAccept?.consume) Inventory.removeItem(eq);
          if ((a.onAccept?.flags || []).some((f) => f.endsWith("_door_unlocked"))) {
            GameAudio.playDoorOpen();
            withView((v) => v.doorSfxPlayed());
          }
        } else if (a.onReject?.message) showMessage(a.onReject.message);
        renderActive();
        break;
      }
      case "takeFromChest": {
        const def = STARLOCK_DATA.ITEMS[a.item];
        clearFlag("inchest_" + a.item);
        addToInventory(a.item);
        showMessage(`You take the ${def ? def.name.toLowerCase() : a.item}.`);
        showPickupNotification(a.item);
        renderActive();
        break;
      }
      case "openCloseup":
        if (a.message) showMessage(a.message);
        openCloseup(a.target);
        break;
      case "gotoRoom":
        withView((v) => v.walkThrough(a.room, typeof a.startWall === "number" ? a.startWall : (STARLOCK_DATA.ROOMS[a.room]?.startWall || 0)));
        break;
      default:
        console.warn("Unknown action type:", a.type, hs);
    }
  }

  /* ---------- Close-ups ----------
     "face" close-ups (terminals, the backlit display): the camera has
     zoomed onto the 3D screen and the controller's UI is laid over it.
     Other close-ups fade the original close-up art in over the zoomed view. */
  const closeupControllers = {};
  function registerCloseupController(id, controller) { closeupControllers[id] = controller; }
  const ctx = () => ({ hasFlag, setFlag, clearFlag, showMessage, renderActive, closeCloseup, showPickupNotification });

  function openCloseup(id) {
    const c = STARLOCK_DATA.CLOSEUPS[id];
    if (!c) { console.warn("Unknown closeup", id); return; }
    const remount = state.activeCloseup === id;
    state.activeCloseup = id;
    withView((v) => v.showCloseup(id, remount, () => mountCloseup(id)));
  }
  function mountCloseup(id) {
    if (state.activeCloseup !== id) return;
    const c = STARLOCK_DATA.CLOSEUPS[id];
    closeupImg.src = CLOSEUP_ART[id] || c.image;
    closeupHs.innerHTML = "";
    closeupHtml.innerHTML = "";
    if (c.kind === "html") {
      closeupEl.classList.add("html-mode");
      closeupHtml.classList.add("active");
      const ctrl = closeupControllers[c.controller];
      if (ctrl && ctrl.mount) ctrl.mount(closeupHtml, ctx());
      else console.warn("No controller registered for HTML closeup:", c.controller);
    } else {
      closeupEl.classList.remove("html-mode");
      closeupHtml.classList.remove("active");
      (c.hotspots || []).forEach((hs) => {
        if (!visibleByFlags(hs)) return;
        const b = document.createElement("button");
        b.className = "hotspot"; b.type = "button"; b.dataset.label = hs.label || hs.id;
        const [x, y, w, h] = hs.geom || hs.bbox;
        Object.assign(b.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
        b.addEventListener("click", (e) => { e.stopPropagation(); handleAction(hs); });
        closeupHs.appendChild(b);
      });
    }
    closeupEl.classList.remove("hidden");
  }
  function closeCloseup() {
    if (state.activeCloseup) {
      const c = STARLOCK_DATA.CLOSEUPS[state.activeCloseup];
      const ctrl = c && c.kind === "html" ? closeupControllers[c.controller] : null;
      if (ctrl && ctrl.unmount) ctrl.unmount();
    }
    state.activeCloseup = null;
    closeupEl.classList.add("hidden");
    closeupEl.classList.remove("html-mode");
    closeupHtml.classList.remove("active");
    closeupHtml.innerHTML = "";
    withView((v) => v.closeupClosed());
  }

  /* ---------- Pickup toast (same as 2D) ---------- */
  function showPickupNotification(itemId) {
    const def = STARLOCK_DATA.ITEMS[itemId];
    if (!def || state.flags.has("inchest_" + itemId)) return;     // still lying in the chest
    const old = document.getElementById("item-pickup-toast");
    if (old) old.remove();
    const toast = document.createElement("div");
    toast.id = "item-pickup-toast";
    toast.className = "item-pickup-toast";
    toast.innerHTML = `<div class="ipt-icon" style="background-image:url('${def.icon}')"></div>
      <div class="ipt-label">Item found</div><div class="ipt-name">${def.name}</div>`;
    stageEl.appendChild(toast);
    requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add("show")));
    setTimeout(() => { toast.classList.remove("show"); toast.classList.add("fade-out"); setTimeout(() => toast.remove(), 600); }, 2800);
  }

  function renderWall() { withView((v) => v.sync()); }
  function renderActive() {
    if (state.activeCloseup) openCloseup(state.activeCloseup);
    renderWall();
    _triggerSave();
  }

  /* ---------- Room / position ---------- */
  function startRoom(roomId) {
    state.currentRoom = roomId;
    state.currentWall = STARLOCK_DATA.ROOMS[roomId]?.startWall || 0;   // rooms built only in 3D have no scenes.js entry
    withView((v) => { v.place(roomId, state.currentWall); v.sync(); });
  }
  function _renderWall() {              // used by SaveManager.restore after overriding currentWall
    const room = state.currentRoom, wall = state.currentWall;
    withView((v) => { v.place(room, wall); v.sync(); });
  }

  // Clicking a hotspot in 3D (the view has already zoomed onto it if needed)
  function runHotspot(hs) { handleAction(hs); }
  function missClick() {
    const eq = Inventory.getEquipped();
    if (!eq) return;
    const def = STARLOCK_DATA.ITEMS[eq];
    showMessage(`${def ? def.name : eq} doesn't work here.`);
  }

  document.addEventListener("keydown", (e) => {
    if ((e.key === "d" || e.key === "D") && !e.target.closest?.("input, textarea")) {
      if (!document.getElementById("game-screen").classList.contains("active")) return;
      state.debug = !state.debug;
      document.getElementById("debug-badge").classList.toggle("hidden", !state.debug);
      withView((v) => v.setDebug(state.debug));
    }
  });

  return {
    startRoom, showMessage, showPickupNotification, setFlag, hasFlag, clearFlag,
    registerCloseupController, setSaveHook,
    _state: state, _renderWall, _attachView, _triggerSave,
    visibleByFlags, runHotspot, missClick, openCloseup, closeCloseup,
  };
})();
