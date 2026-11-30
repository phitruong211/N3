import { useEffect, useMemo, useRef, useState } from "react";
import type { ImportedCard } from "@/lib/ankiImport";
import { applyResolvedTemplate, mergeSideStyle, noteTypeIdForKind, noteTypeOf, resolveTemplate, type CardField, type DeckConfig } from "@/lib/deckFormat";
import { CARD_PRESETS, activePreset, applyPreset } from "@/lib/cardPresets";
import { surfaceStyle } from "@/lib/cardSurface";
import { fontStack } from "@/lib/fontRegistry";
import { X } from "@/components/ui/icons";
import { CardFace, SideEditor } from "./CardPresentation";
import { hasSeparateSideStyles } from "@/lib/cardAppearance";
import { CardFields } from "./CardFields";
import { NoteTypeEditor } from "./NoteTypeEditor";
import { StyleEditor } from "./StyleEditor";
import "./studySession.css";

type Tab = "sides" | "look" | "card" | "advanced";
const TABS: Array<[Tab, string]> = [["sides", "Mặt trước & sau"], ["look", "Mẫu"], ["card", "Thẻ này"], ["advanced", "Nâng cao"]];

const SAMPLE: ImportedCard = {
  id: "preview", front: "日本語を勉強する", back: "Học tiếng Nhật", reading: "にほんごをべんきょうする", backReading: "",
  hanViet: "Nhật Bản Ngữ · Miễn Cường", notes: "Ghi chú sẽ xuất hiện ở đây.", kind: "vocabulary",
};

/** One face of one card, drawn exactly as a study session draws it. */
function Face({ card, config, deckName, side }: { card: ImportedCard; config: DeckConfig; deckName: string; side: "front" | "back" }) {
  const type = noteTypeOf(config, card.noteType ?? noteTypeIdForKind(card.kind));
  const template = resolveTemplate(config, type.id);
  const sideFields = template[side].fields;
  const fields: CardField[] = side === "back" && template.back.showFront && !sideFields.includes("front") ? ["front", ...sideFields] : sideFields;
  const style = mergeSideStyle(template[side].style, card.style);
  return <div className="study-session-card card-designer-card" data-side={side} data-card-theme={style.theme} style={surfaceStyle(style)}>
    <p className="study-session-face-label" aria-hidden="true">{type.name} · {side === "front" ? "Câu hỏi" : "Đáp án"}</p>
    <div className="study-session-face"><CardFace card={card} deckName={deckName} fields={fields} template={template} side={side}/></div>
  </div>;
}

// shortcut: draws the first PAGE cards and more on request, switch to a virtual list if decks of thousands feel slow.
const PAGE = 60;

/**
 * The deck's card designer: every card on the left, front and back, exactly as a study session draws them, and every tier of the
 * look on the right — one-tap presets, the note type's layout and per-field styles, the whole deck, and this one card.
 * Nothing is saved until "Lưu thiết kế"; the preview follows every change.
 */
export function CardDesigner({ deckName, config, cards, startCardId, canEditCard, busy, error, onCancel, onSave }: {
  deckName: string;
  config: DeckConfig;
  cards: ImportedCard[];
  startCardId?: string;
  /** Whether a card's content and own look can be saved (personal decks). */
  canEditCard: boolean;
  busy: boolean;
  error?: string;
  onCancel: () => void;
  /** The edited deck config, and the cards whose content or own look changed. */
  onSave: (config: DeckConfig, changedCards: ImportedCard[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); opener?.focus(); };
  }, []);

  const pool = useMemo(() => cards.length ? cards : [SAMPLE], [cards]);
  const [draft, setDraft] = useState(config);
  const [edits, setEdits] = useState<Record<string, ImportedCard>>({});
  const [index, setIndex] = useState(() => Math.max(0, pool.findIndex(card => card.id === startCardId)));
  const [shown, setShown] = useState(() => Math.max(PAGE, index + 1));
  const [tab, setTab] = useState<Tab>("sides");
  const [side, setSide] = useState<"front" | "back">("front");
  // Faces are drawn at study size and zoomed to fill their column, so the preview reads like the real card.
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = grid.current;
    if (!element) return;
    let frame = 0;
    // Next frame, so a scrollbar the new size brings does not re-enter the observer in the same frame.
    const observer = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => element.style.setProperty("--thumb-zoom", String(Math.min(.8, Math.max(.28, (entry.contentRect.width - 46) / 1120)))));
    });
    observer.observe(element);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  const card = edits[pool[index].id] ?? pool[index];
  const type = noteTypeOf(draft, card.noteType ?? noteTypeIdForKind(card.kind));
  const template = resolveTemplate(draft, type.id);
  const [separateSides, setSeparateSides] = useState(() => hasSeparateSideStyles(template));
  // The simple editor works on one note type's resolved layout, the same shape the old "Tùy chỉnh bộ thẻ" dialog edited.
  const setTemplate = (update: (previous: typeof template) => typeof template) =>
    setDraft(previous => applyResolvedTemplate(previous, type.id, update(resolveTemplate(previous, type.id))));
  const usage = useMemo(() => pool.filter(item => noteTypeOf(draft, item.noteType ?? noteTypeIdForKind(item.kind)).id === type.id).length, [pool, draft, type.id]);
  const changed = Object.values(edits).filter(edit => JSON.stringify(edit) !== JSON.stringify(pool.find(item => item.id === edit.id)));
  const dirty = JSON.stringify(draft) !== JSON.stringify(config) || changed.length > 0;
  const current = activePreset(draft);

  return <dialog ref={dialog} className="card-designer" aria-labelledby="card-designer-title"
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <header className="card-designer-head">
      <div className="min-w-0">
        <p className="study-eyebrow">Thiết kế thẻ</p>
        <h2 id="card-designer-title" className="truncate text-xl font-semibold">{deckName}</h2>
      </div>
      <button className="study-button !p-2" onClick={onCancel} disabled={busy} aria-label="Đóng"><X size={20}/></button>
    </header>

    <div className="card-designer-body">
      <section className="card-designer-stage" aria-label={`Tất cả thẻ (${pool.length})`}>
        <p className="card-designer-stage-note">{pool.length} thẻ · mặt trước và mặt sau. Mọi thay đổi ở phần tùy chỉnh hiện ngay trên từng thẻ; chọn một thẻ để sửa riêng nó ở tab “Thẻ này”.</p>
        <div ref={grid} className="card-designer-grid">
          {pool.slice(0, shown).map((item, i) => {
            const view = edits[item.id] ?? item;
            return <div key={item.id} className="card-designer-tile" data-selected={i === index || undefined}>
              <button type="button" className="card-designer-tile-pick" aria-pressed={i === index} onClick={() => setIndex(i)}>
                <span className="tabular-nums">{i + 1}.</span> <span lang="ja" className="font-jp truncate">{view.front}</span>
                {i === index && <span className="card-designer-tile-badge">Đang chọn</span>}
              </button>
              {/* Inert so the faces' own buttons stay out of the tab order; the button above picks the card. */}
              <div className="card-designer-faces" inert>
                {(["front", "back"] as const).map(side => <figure key={side} className="card-designer-face">
                  <figcaption>{side === "front" ? "Mặt trước" : "Mặt sau"}</figcaption>
                  <Face card={view} config={draft} deckName={deckName} side={side}/>
                </figure>)}
              </div>
            </div>;
          })}
        </div>
        {shown < pool.length && <button className="study-button" onClick={() => setShown(count => count + PAGE)}>Hiện thêm {Math.min(PAGE, pool.length - shown)} thẻ</button>}
      </section>

      <section className="card-designer-panel" aria-label="Tùy chỉnh">
        <div className="card-designer-tabs" role="tablist" aria-label="Phần tùy chỉnh">
          {TABS.filter(([id]) => id !== "card" || canEditCard).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>

        <div className="card-designer-pane">
          {tab === "look" && <>
            <p className="study-copy">Chọn một kiểu cho cả bộ. Cỡ chữ và màu riêng của từng trường vẫn được giữ.</p>
            <div className="card-designer-presets">
              {CARD_PRESETS.map(preset => {
                const s = preset.style;
                const dark = s.theme === "dark";
                return <button key={preset.id} className="card-designer-preset" aria-pressed={current === preset.id} onClick={() => setDraft(applyPreset(draft, preset))}>
                  <span className="card-designer-swatch" aria-hidden="true" data-theme={s.theme}
                    style={{ background: s.colors?.bg ?? (dark ? "#0F1630" : s.theme === "system" ? "var(--color-surface)" : "#FAF7F1"), color: s.colors?.fg ?? (dark ? "#ECE6D8" : "var(--color-text)"), fontFamily: fontStack(s.font?.family), textAlign: s.align }}>
                    <span style={{ color: s.colors?.accent ?? (dark ? "#E4CE9E" : "var(--color-accent-text)") }}>にほん</span>
                    <b>日本</b>
                  </span>
                  <span className="text-sm font-semibold">{preset.name}</span>
                  <span className="text-xs text-[var(--color-text-secondary)]">{preset.note}</span>
                </button>;
              })}
            </div>
            {!current && <p className="text-xs text-[var(--color-text-tertiary)]">Bộ này đang dùng kiểu tự chỉnh. Chọn một mẫu sẽ thay kiểu chung của bộ và của loại thẻ.</p>}
          </>}

          {tab === "sides" && <>
            <p className="study-copy">Chọn mặt, tick trường muốn hiện và chỉnh chữ. Áp dụng cho {usage} thẻ loại <b>{type.name}</b>; bên cạnh hiện ngay từng thẻ.</p>
            <SideEditor template={template} setTemplate={setTemplate} side={side} onSide={setSide} separateSides={separateSides} onSeparateSides={setSeparateSides}/>
          </>}

          {tab === "advanced" && <>
            <p className="study-copy">Thêm, đổi tên, đổi kiểu trường và giao diện riêng từng trường của loại thẻ <b>{type.name}</b>. Thường không cần: tab “Mặt trước & sau” đủ cho việc chỉnh hằng ngày.</p>
            <NoteTypeEditor type={type} deckStyle={draft.style} onChange={next => setDraft({ ...draft, noteTypes: draft.noteTypes.map(item => item.id === next.id ? next : item) })}/>
            <details className="rounded-xl border border-[var(--color-border)] p-3">
              <summary className="cursor-pointer font-semibold">Kiểu chung cả bộ</summary>
              <div className="mt-3"><StyleEditor label="Kiểu cả bộ" value={draft.style} onChange={next => setDraft(({ style: _drop, ...rest }) => next ? { ...rest, style: next } : rest as DeckConfig)}/></div>
            </details>
          </>}

          {tab === "card" && canEditCard && <>
            <p className="study-copy">Nội dung và giao diện riêng của thẻ <b>{card.front}</b>, ví dụ đổi màu để đánh dấu một thẻ khó.</p>
            <CardFields key={card.id} card={card} noteTypes={draft.noteTypes} compact showPreview={false} onChange={next => setEdits(all => ({ ...all, [card.id]: next }))}/>
          </>}
        </div>

        <footer className="card-designer-foot">
          {error && <p role="alert" className="mr-auto text-sm text-[var(--color-error)]">{error}</p>}
          <button className="study-button" onClick={onCancel} disabled={busy}>Hủy</button>
          <button className="study-button study-button-primary" disabled={busy || !dirty} onClick={() => onSave(draft, changed)}>
            {busy ? "Đang lưu…" : "Lưu thiết kế"}
          </button>
        </footer>
      </section>
    </div>
  </dialog>;
}
