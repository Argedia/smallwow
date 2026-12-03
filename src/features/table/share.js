// Sharing the table: one QR and the same link carry its setup and whole
// history. Opening a link later adds only what this device is missing;
// anything that would lose changes asks first.
import { encodeShare, decodeShare, compare } from "./model/link.js";
import { esc, sheet } from "../../lib/html.js";
import { plural } from "../../lib/text.js";
import { notify } from "../../ui/toast.js";
import { openDialog, closeDialog, dialogElement } from "../../ui/dialog.js";
import { MODE_LABELS } from "./forms.js";

/** `showMesa()` switches to the Mesa section; `render()` redraws. */
export function createSharing({ store, showMesa, render }) {
  let sharedTable = null; // the link's table, while asking what to do
  const changes = (count) => plural(count, "cambio");
  const describe = (value) => {
    const { players, mode, names } = value.setup;
    return `${players} jugadores${names ? ` (${esc(names.join(", "))})` : ""} · ${MODE_LABELS[mode].toLowerCase()} · ${changes(value.history.length)}`;
  };

  function sharedParams() {
    const inHash = location.hash.indexOf("?");
    if (inHash >= 0) return location.hash.slice(inHash + 1);
    // Version-2 links carried the table in the query string.
    return new URLSearchParams(location.search).has("v") ? location.search : "";
  }

  /** The table in the address, if any: open it, update ours or ask. */
  function openShared() {
    const params = sharedParams();
    if (!params) return;
    // Clean the address: reloading must not ask again.
    window.history.replaceState(null, "", `${location.pathname}#mesa`);
    showMesa();
    let shared = null;
    try {
      shared = decodeShare(params);
    } catch (error) {
      render();
      notify(`El enlace compartido no es válido. ${error.message}`);
      return;
    }
    if (!shared) return render();
    const table = store.table;
    const relation = compare(table, shared);
    const kind = relation.kind;
    if (kind === "empty")
      return store.commit(shared, "Mesa compartida abierta");
    if (kind === "ahead")
      return store.commit(
        shared,
        `Mesa al día: ${plural(relation.pending, "cambio nuevo", "cambios nuevos")}`,
      );
    render();
    if (kind === "same") return notify("Ya tenías esta mesa al día.");
    if (kind === "behind")
      return notify(
        `El enlace es anterior a tu mesa (que va ${changes(relation.ahead)} por delante): se conserva tu progreso.`,
      );
    // Another table, or this one with differences: ask, and keep ours unless
    // the player chooses the link's.
    sharedTable = shared;
    const reason =
      kind === "other"
        ? "Es otra mesa. Abrirla reemplaza la que tienes ahora."
        : kind === "setup"
          ? `Es tu mesa, pero no coincide: ${relation.reasons.join("; ")}.`
          : `Es tu mesa, pero desde el cambio ${relation.common + 1} los historiales son distintos (${changes(relation.local)} aquí, ${relation.shared} en el enlace).`;
    openDialog(
      sheet({
        title:
          kind === "other"
            ? "Abrir otra mesa"
            : "La mesa del enlace es distinta",
        extra: `<p>${reason}</p>`,
        body: `<p class="muted share-compare"><span>En el enlace: ${describe(shared)}</span><span>En este dispositivo: ${describe(table)}</span></p>`,
        actions: `<button class="text-button" data-action="close">Mantener la mía</button><button class="button" data-action="load-shared">${kind === "other" ? "Abrir la del enlace" : "Usar la del enlace"}</button>`,
      }),
      "detail-drawer",
      "MESA COMPARTIDA",
    );
  }

  const shareUrl = () =>
    `${location.origin}${location.pathname}#mesa?${encodeShare(store.table)}`;

  /** One QR and the same link, for a late player or to update a device. */
  async function shareTable() {
    const url = shareUrl();
    const { default: qrcode } = await import("../../vendor/qrcode.js");
    const qr = qrcode(0, "M");
    qr.addData(url, "Byte");
    qr.make();
    openDialog(
      sheet({
        title: "Compartir mesa",
        intro:
          "Escanéalo con otro móvil para seguir esta mesa. Para ponerlo al día más tarde, vuelve a escanearlo: solo se añaden los cambios nuevos.",
        body: `<div class="share-qr">${qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true, title: "QR de la mesa" })}</div>
        <p class="share-id">${describe(store.table)}</p>`,
        actions: `<button class="button primary" data-action="copy-link">Copiar enlace</button>${navigator.share ? '<button class="button" data-action="send-link">Enviar…</button>' : ""}`,
        after: `<label class="visually-hidden" for="share-link">Enlace</label>
        <input id="share-link" class="share-link" readonly value="${esc(url)}">`,
      }),
      "detail-drawer",
      "MESA",
    );
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl());
      notify("Enlace copiado");
    } catch {
      dialogElement.querySelector("#share-link")?.select();
      notify("Copia el enlace seleccionado.");
    }
  }

  return {
    openShared,
    actions: {
      share: () => {
        closeDialog();
        return shareTable();
      },
      "copy-link": () => copyLink(),
      "send-link": async () => {
        try {
          await navigator.share({
            title: "Mesa · Small World of Warcraft",
            url: shareUrl(),
          });
        } catch {
          // Cancelled by the player.
        }
      },
      "load-shared": () => {
        if (!sharedTable) return;
        const shared = sharedTable;
        sharedTable = null;
        closeDialog();
        store.commit(shared, "Mesa del enlace abierta");
      },
    },
  };
}
