// テキスト → [{label, items}] への変換（DOM / ComfyUI に依存しない）

export function parseGroups(text) {
    const groups = [];
    let depth = 0, buf = "", items = [], label = "", comment = "", ignored = 0;

    const pushItem = () => {
        const item = buf.trim();
        if (item) items.push(item);
        buf = "";
    };

    for (const raw of String(text ?? "").split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith("//") || line.startsWith("#")) {
            // グループの外のコメントは、次のグループの見出しになる
            if (depth === 0) comment = line.replace(/^(\/\/|#)+/, "").trim();
            continue;
        }
        if (depth > 0 && buf) buf += " ";
        let outside = "";
        for (const c of line) {
            if (depth === 0) {
                if (c === "{") {
                    depth = 1;
                    label = comment || `グループ${groups.length + 1}`;
                    comment = "";
                    items = [];
                    buf = "";
                } else outside += c;
                continue;
            }
            if (c === "{") depth++;
            if (c === "}") depth--;
            if (depth === 0) {
                pushItem();
                if (items.length) groups.push({ label, items });
            } else if (c === "|" && depth === 1) pushItem();
            else buf += c;
        }
        if (outside.replace(/[\s,]/g, "")) ignored++;
    }

    if (depth > 0) return { groups: [], ignored, error: "「}」が閉じられていません" };
    return { groups, ignored, error: groups.length ? "" : "{A|B|C} 形式のグループがありません" };
}

// Prompt JSON → キーワードごとのグループ
export function parseDict(jsonText) {
    const fail = (error) => ({ groups: [], ignored: 0, error });
    let data;
    try {
        data = JSON.parse(jsonText);
    } catch (e) {
        return fail(`JSONの書式エラー: ${e.message}`);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return fail("JSONの一番外側は { } にしてください");

    const groups = [];
    for (const [key, value] of Object.entries(data)) {
        const entry = typeof value === "string" ? { 0: value } : value;
        if (!entry || typeof entry !== "object" || !Object.values(entry).every((v) => typeof v === "string"))
            return fail(`「${key}」の値は文字列か {番号: 文字列} にしてください`);
        const items = Object.entries(entry).map(([number, prompt]) => ({
            label: `${key}:${number}　${prompt.length > 40 ? prompt.slice(0, 40) + "…" : prompt}`,
            value: `${key}:${number}`,
        }));
        if (items.length) groups.push({ label: key, items });
    }
    return { groups, ignored: 0, error: groups.length ? "" : "JSONに項目がありません" };
}
