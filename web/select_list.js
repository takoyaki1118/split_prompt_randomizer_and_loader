import { app } from "../../scripts/app.js";
import { parseGroups, parseDict } from "./select_list_parser.js";

const NODE_ID = "PromptSelectList";
const PROP = "select_list"; // ワークフローに保存する一覧

const findWidget = (node, name) => node.widgets?.find((w) => w.name === name);

// 入力が接続されていれば接続元をたどって文字列を読む。読めなければ null
function readSource(node, inputName, widgetName, depth = 0) {
    const slot = node.inputs?.findIndex((i) => i.name === inputName && i.link != null) ?? -1;
    if (slot < 0) return findWidget(node, widgetName)?.value ?? null;
    const source = node.getInputNode(slot);
    if (!source || depth > 8) return null;
    if (findWidget(source, widgetName)) return readSource(source, widgetName, widgetName, depth + 1);
    const widget = source.widgets?.find((w) => typeof w.value === "string");
    if (widget) return widget.value;
    // Reroute などは1つ目の入力をさらにたどる
    const first = source.inputs?.[0]?.name;
    return first ? readSource(source, first, widgetName, depth + 1) : null;
}

function setup(node) {
    const selected = findWidget(node, "selected");

    // 実際に Python へ渡る値は非表示にし、セレクトから書き込む
    selected.hidden = true;
    selected.options = { ...selected.options, hidden: true };

    const SELECT_STYLE =
        "width:100%;padding:4px 6px;border-radius:4px;box-sizing:border-box;" +
        "background:var(--comfy-input-bg,#222);color:var(--input-text,#ddd);" +
        "border:1px solid var(--border-color,#4e4e4e);";

    const box = document.createElement("div");
    box.style.cssText = "display:flex;flex-direction:column;gap:4px;width:100%;";

    // --- テキストモード用：単一セレクト ---
    const singleSelect = document.createElement("select");
    singleSelect.style.cssText = SELECT_STYLE;

    // --- JSON辞書モード用：2段セレクト（キーワード ＋ 番号/名前） ---
    const dictWrap = document.createElement("div");
    dictWrap.style.cssText = "display:none;flex-direction:column;gap:4px;width:100%;";

    const makeRow = (labelText) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;gap:6px;width:100%;";
        const lbl = document.createElement("span");
        lbl.textContent = labelText;
        lbl.style.cssText =
            "font-size:11px;color:var(--descrip-text,#aaa);white-space:nowrap;min-width:56px;";
        const sel = document.createElement("select");
        sel.style.cssText = SELECT_STYLE + "flex:1;min-width:0;";
        row.append(lbl, sel);
        return { row, sel };
    };

    const { row: keywordRow, sel: keywordSelect } = makeRow("キーワード");
    const { row: variantRow, sel: variantSelect } = makeRow("番号/名前");
    dictWrap.append(keywordRow, variantRow);

    const status = document.createElement("div");
    status.style.cssText = "font-size:11px;color:var(--descrip-text,#999);";

    box.append(singleSelect, dictWrap, status);

    const state = () => node.properties?.[PROP];

    // 2段セレクトの選択値を確定して Python 側 widget へ書き込む
    const commitDictSelection = () => {
        const data = state();
        if (!data || data.mode !== "dict" || !data.entries?.length) return;
        const kIdx = Math.min(Math.max(0, Number(data.kIdx) || 0), data.entries.length - 1);
        const entry = data.entries[kIdx];
        const vIdx = Math.min(Math.max(0, Number(data.vIdx) || 0), entry.variants.length - 1);
        data.kIdx = kIdx;
        data.vIdx = vIdx;
        const variant = entry.variants[vIdx];
        selected.value = variant.value;
        app.graph?.setDirtyCanvas(true, true);
    };

    // 選択中キーワードに応じて 2段目（番号/名前）を描画
    const renderVariants = () => {
        const data = state();
        variantSelect.replaceChildren();
        if (!data || data.mode !== "dict" || !data.entries?.length) {
            variantRow.style.display = "none";
            return;
        }
        const entry = data.entries[data.kIdx] ?? data.entries[0];
        if (!entry || entry.variants.length <= 1) {
            // バリエーションが1つだけなら 2段目は隠す
            variantRow.style.display = "none";
            data.vIdx = 0;
            return;
        }
        variantRow.style.display = "flex";
        entry.variants.forEach((v, idx) => {
            variantSelect.append(new Option(v.label, String(idx)));
        });
        const vIdx = Math.min(Math.max(0, Number(data.vIdx) || 0), entry.variants.length - 1);
        data.vIdx = vIdx;
        variantSelect.value = String(vIdx);
    };

    const render = () => {
        const data = state();
        singleSelect.replaceChildren();
        keywordSelect.replaceChildren();
        variantSelect.replaceChildren();

        if (!data) {
            singleSelect.style.display = "block";
            dictWrap.style.display = "none";
            singleSelect.disabled = true;
            singleSelect.add(new Option("（リスト未作成）", ""));
            return;
        }

        if (data.mode === "dict") {
            singleSelect.style.display = "none";
            dictWrap.style.display = "flex";
            const hasEntries = Array.isArray(data.entries) && data.entries.length > 0;
            keywordSelect.disabled = !hasEntries;
            if (!hasEntries) {
                keywordSelect.add(new Option("（項目なし）", ""));
                variantRow.style.display = "none";
                return;
            }
            data.entries.forEach((entry, idx) => {
                keywordSelect.append(new Option(entry.key, String(idx)));
            });
            const kIdx = Math.min(Math.max(0, Number(data.kIdx) || 0), data.entries.length - 1);
            data.kIdx = kIdx;
            keywordSelect.value = String(kIdx);
            renderVariants();
            return;
        }

        // 従来の text モード
        dictWrap.style.display = "none";
        singleSelect.style.display = "block";
        singleSelect.disabled = !data.groups?.length;
        if (singleSelect.disabled) {
            singleSelect.add(new Option("（リスト未作成）", ""));
            return;
        }
        data.groups.forEach((group, g) => {
            const optgroup = document.createElement("optgroup");
            optgroup.label = group.label;
            group.items.forEach((item, i) => optgroup.append(new Option(item.label ?? item, `${g}:${i}`)));
            singleSelect.append(optgroup);
        });
        singleSelect.value = data.key;
    };

    const chooseSingle = (key) => {
        const [g, i] = key.split(":").map(Number);
        state().key = key;
        const item = state().groups[g].items[i];
        selected.value = item.value ?? item;
        app.graph?.setDirtyCanvas(true, true);
    };

    const update = () => {
        let text = readSource(node, "text", "text");
        // text が空で Prompt JSON が接続されていれば、JSONから2段セレクト一覧を作る
        const useDict =
            text !== null && !text.trim() && node.inputs?.some((i) => i.name === "prompt_dict" && i.link != null);
        if (useDict) text = readSource(node, "prompt_dict", "json_text");
        if (text === null) {
            status.textContent = "接続元の文字列を読み取れません。文字列ノードを直接つないでください";
            return;
        }

        const old = state();
        node.properties ??= {};

        if (useDict) {
            const { entries, error } = parseDict(text);
            let kIdx = 0;
            let vIdx = 0;
            if (old && old.mode === "dict" && entries.length) {
                // 同じキーワードが残っていれば選択を維持
                const prevKey = old.entries?.[old.kIdx]?.key;
                const foundK = entries.findIndex((e) => e.key === prevKey);
                if (foundK >= 0) {
                    kIdx = foundK;
                    const prevVar = old.entries[old.kIdx]?.variants?.[old.vIdx]?.subKey;
                    const foundV = entries[kIdx].variants.findIndex((v) => v.subKey === prevVar);
                    if (foundV >= 0) vIdx = foundV;
                }
            }
            node.properties[PROP] = { mode: "dict", text, entries, kIdx, vIdx };
            selected.value = "";
            render();
            if (entries.length) {
                commitDictSelection();
            }
            const totalVariants = entries.reduce((n, e) => n + e.variants.length, 0);
            status.textContent = error || `${entries.length}キーワード / ${totalVariants}件`;
            node.setSize?.(node.computeSize());
            return;
        }

        const { groups, ignored, error } = parseGroups(text);
        // 内容が同じなら選択を維持、変わっていれば以前のものは破棄
        const key = old && old.mode !== "dict" && old.text === text ? old.key : "0:0";
        node.properties[PROP] = { mode: "text", text, groups, key };
        selected.value = "";
        render();
        if (groups.length) {
            chooseSingle(key);
            singleSelect.value = key;
        }
        const count = groups.reduce((n, g) => n + g.items.length, 0);
        status.textContent =
            error ||
            `${groups.length}グループ / ${count}件` +
                (ignored ? `（括弧の外の${ignored}行は対象外）` : "");
        node.setSize?.(node.computeSize());
    };

    singleSelect.addEventListener("change", () => chooseSingle(singleSelect.value));
    keywordSelect.addEventListener("change", () => {
        const data = state();
        if (!data || data.mode !== "dict") return;
        data.kIdx = Number(keywordSelect.value) || 0;
        data.vIdx = 0;
        renderVariants();
        commitDictSelection();
        node.setSize?.(node.computeSize());
    });
    variantSelect.addEventListener("change", () => {
        const data = state();
        if (!data || data.mode !== "dict") return;
        data.vIdx = Number(variantSelect.value) || 0;
        commitDictSelection();
    });

    // キャンバス側にクリックを奪われないようにする
    for (const el of [singleSelect, keywordSelect, variantSelect]) {
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
    }

    const button = node.addWidget("button", "リストを更新", null, update, { serialize: false });
    button.serialize = false;

    const getHeight = () => {
        const data = state();
        if (data?.mode === "dict") {
            const entry = data.entries?.[data.kIdx];
            // 2段目が表示されているときは高さを広げる
            return entry && entry.variants.length > 1 ? 84 : 56;
        }
        return 56;
    };

    const dom = node.addDOMWidget("select_menu", "select_list", box, {
        serialize: false,
        getMinHeight: getHeight,
        getMaxHeight: getHeight,
    });
    dom.serialize = false;

    // ワークフロー読み込み・ノード複製時に一覧を復元
    const onConfigure = node.onConfigure;
    node.onConfigure = function (...args) {
        const result = onConfigure?.apply(this, args);
        render();
        node.setSize?.(node.computeSize());
        return result;
    };

    render();
}

app.registerExtension({
    name: "split_prompt_randomizer_and_loader.select_list",
    nodeCreated(node) {
        if (node.comfyClass === NODE_ID) setup(node);
    },
});
