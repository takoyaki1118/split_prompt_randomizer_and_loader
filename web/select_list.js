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

    const box = document.createElement("div");
    box.style.cssText = "display:flex;flex-direction:column;gap:4px;width:100%;";
    const select = document.createElement("select");
    select.style.cssText =
        "width:100%;padding:4px;border-radius:4px;" +
        "background:var(--comfy-input-bg,#222);color:var(--input-text,#ddd);" +
        "border:1px solid var(--border-color,#4e4e4e);";
    const status = document.createElement("div");
    status.style.cssText = "font-size:11px;color:var(--descrip-text,#999);";
    box.append(select, status);

    const state = () => node.properties?.[PROP];

    const render = () => {
        const data = state();
        select.replaceChildren();
        select.disabled = !data?.groups.length;
        if (select.disabled) {
            select.add(new Option("（リスト未作成）", ""));
            return;
        }
        data.groups.forEach((group, g) => {
            const optgroup = document.createElement("optgroup");
            optgroup.label = group.label;
            group.items.forEach((item, i) => optgroup.append(new Option(item.label ?? item, `${g}:${i}`)));
            select.append(optgroup);
        });
        select.value = data.key;
    };

    const choose = (key) => {
        const [g, i] = key.split(":").map(Number);
        state().key = key;
        const item = state().groups[g].items[i];
        selected.value = item.value ?? item;
        app.graph?.setDirtyCanvas(true, true);
    };

    const update = () => {
        let text = readSource(node, "text", "text");
        // text が空で Prompt JSON が接続されていれば、JSONから一覧を作る
        const useDict =
            text !== null && !text.trim() && node.inputs?.some((i) => i.name === "prompt_dict" && i.link != null);
        if (useDict) text = readSource(node, "prompt_dict", "json_text");
        if (text === null) {
            status.textContent = "接続元の文字列を読み取れません。文字列ノードを直接つないでください";
            return;
        }
        const { groups, ignored, error } = (useDict ? parseDict : parseGroups)(text);
        const old = state();
        // 内容が同じなら選択を維持、変わっていれば以前のものは破棄
        const key = old && old.text === text ? old.key : "0:0";
        node.properties ??= {};
        node.properties[PROP] = { text, groups, key };
        selected.value = "";
        render();
        if (groups.length) {
            choose(key);
            select.value = key;
        }
        const count = groups.reduce((n, g) => n + g.items.length, 0);
        status.textContent =
            error ||
            `${groups.length}グループ / ${count}件` +
                (ignored ? `（括弧の外の${ignored}行は対象外）` : "");
    };

    select.addEventListener("change", () => choose(select.value));
    // キャンバス側にクリックを奪われないようにする
    select.addEventListener("pointerdown", (e) => e.stopPropagation());

    const button = node.addWidget("button", "リストを更新", null, update, { serialize: false });
    button.serialize = false;

    const dom = node.addDOMWidget("select_menu", "select_list", box, {
        serialize: false,
        getMinHeight: () => 56,
        getMaxHeight: () => 56,
    });
    dom.serialize = false;

    // ワークフロー読み込み・ノード複製時に一覧を復元
    const onConfigure = node.onConfigure;
    node.onConfigure = function (...args) {
        const result = onConfigure?.apply(this, args);
        render();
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
