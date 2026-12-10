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

// Prompt JSON → 2段セレクト用 [{ key, variants: [{ subKey, label, value }] }]
// 値のプロンプト本文はラベルに含めず、キーワードと番号/名前のみを表示する
export function parseDict(jsonText) {
    const fail = (error) => ({ entries: [], error });
    let data;
    try {
        data = JSON.parse(jsonText);
    } catch (e) {
        return fail(`JSONの書式エラー: ${e.message}`);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return fail("JSONの一番外側は { } にしてください");
    }

    const entries = [];
    for (const [key, value] of Object.entries(data)) {
        const entry = typeof value === "string" ? { "0": value } : value;
        if (!entry || typeof entry !== "object" || Array.isArray(entry) || !Object.values(entry).every((v) => typeof v === "string")) {
            return fail(`「${key}」の値は文字列か {番号または名前: 文字列} にしてください`);
        }
        const subKeys = Object.keys(entry);
        const variants = subKeys.map((subKey) => ({
            subKey,
            // 番号/名前だけをすっきり表示（プロンプト本文は出さない）
            label: subKey,
            // 単一項目なら key のみ、複数なら key:subKey を渡す
            value: subKeys.length > 1 ? `${key}:${subKey}` : key,
        }));
        if (variants.length) {
            entries.push({ key, variants });
        }
    }
    return { entries, error: entries.length ? "" : "JSONに項目がありません" };
}
