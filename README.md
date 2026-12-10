# Split Prompt Randomizer & Loader

ComfyUI カスタムノード。  
キャラクター名選出フィールドと一般プロンプト選出フィールドを分離し、`{A|B|C}` 構文をシード制御でランダム解決した上で、選ばれたキャラクター名に対応するリファレンス画像を自動ロードします。

## 機能

- **2つの独立したテキストフィールド**
  - `character_text` : キャラクター名専用
  - `general_text` : 一般プロンプト専用
- **コメント行の除外**
  - `#` または `//` で始まる行は完全に無視されます
- **`{A|B|C}` ランダム構文**
  - パイプ区切りの選択肢からランダムに1つを選択
  - ネスト（入れ子）および複数ブロックに対応
  - `seed` で再現可能
- **ゆらぎ吸収マッチング**
  - キャラクター名と画像ファイル名を比較する際に以下を正規化
    - すべて小文字化
    - 半角スペース / アンダーバー `_` / ハイフン `-` を除去
  - 例: `yakumo yukari` ↔ `yakumo_yukari.png` / `YakumoYukari.jpg`
- **グループ指定（group_id）**
  - コメント行を除いた各行を1グループとして扱う
  - `group_id = 0` → 全グループからランダムに1行選ぶ
  - `group_id = 1` → 1行目、`2` → 2行目…を固定選択
  - 選んだ行の中の `{A|B|C}` だけをランダム解決（1人だけ出る）
- **コスチューム指定（costume_id）**
  - `costume_id = 0` → 基本画像（`yakumo_yukari.png`）
  - `costume_id = 1` → `yakumo_yukari_COS1.png` などを探す
  - 指定番号の COS が存在しない場合は **基本画像にフォールバック**
  - プロンプト文字列には COS 接尾辞は一切入らない
- **JSONプロンプト参照（オリキャラ対応）**
  - `characters/prompts.json`（または `prompt_json` で指定）から名前でプロンプトを取得
  - JSONに名前がある → そのプロンプトを `character_output` に使用
  - JSONに名前がない → 従来どおり名前そのものを出力
  - コスチューム別プロンプトにも対応（後述）
- **リファレンス画像出力**
  - マッチした画像を `IMAGE` として出力
  - 見つからない場合や空欄の場合は **512×512 の黒画像** を出力

## インストール

1. このフォルダを `ComfyUI/custom_nodes/` にコピー
2. ComfyUI を再起動

または ZIP を展開して配置。

## キャラクター画像の置き場所

**このパッケージ内の `characters/` フォルダ** に画像を置いてください。

```
split_prompt_randomizer_and_loader/
├── __init__.py
├── nodes.py
├── web/                      ← セレクトメニュー用JS
│   ├── select_list.js
│   └── select_list_parser.js
├── characters/               ← ここにキャラ画像を置く
│   ├── yakumo_yukari.png
│   ├── hakurei_reimu.jpg
│   └── ...
├── pyproject.toml
└── README.md
```

- `character_dir` のデフォルトは `"characters"`（パッケージ内相対パス）
- 別フォルダを使いたい場合は `character_dir` を変更（例: `"refs"` → パッケージ内の `refs/` を見る）

## 使い方

1. ノード検索で **「Split Prompt Randomizer & Loader」** を追加
2. パッケージ内の `characters/` にキャラクター画像を配置
3. テキストフィールドにプロンプトを記入

### 入力例

**character_text**
```
# 東方キャラ
{yakumo yukari|hakurei reimu|kirisame marisa}
```

**general_text**
```
{masterpiece, best quality|high quality}, {1girl|2girls}, {outdoors|indoors}
```

同じ `seed` 値なら常に同じ選択結果になります。

## 入出力仕様

### 入力

| 名前 | 型 | デフォルト | 説明 |
|------|-----|------------|------|
| character_text | STRING (multiline) | "" | キャラクター名選出専用 |
| general_text | STRING (multiline) | "" | 一般プロンプト選出専用 |
| character_dir | STRING | "characters" | このパッケージ内の相対パス |
| prompt_json | STRING | "prompts.json" | プロンプト定義JSON（相対パス） |
| group_id | INT | 0 | グループ行指定（0=ランダム、1=1行目、2=2行目…） |
| costume_id | INT | 0 | コスチューム番号（0=基本、1以上=COS番号。なければ基本にフォールバック） |
| seed | INT | 0 | 乱数シード |

### 出力

| 名前 | 型 | 説明 |
|------|-----|------|
| character_output | STRING | 解決済みキャラクター名 |
| general_output | STRING | 解決済み一般プロンプト |
| character_image | IMAGE | マッチしたリファレンス画像（なければ黒画像） |


## JSONプロンプト（オリキャラ・既存キャラ共通）

`characters/prompts.json` に定義を書きます。

### シンプル（文字列）

```json
{
  "sister claire": "sister claire, nun, blonde hair, blue eyes, habit",
  "higuchi kaede": "higuchi kaede, antlers, long blonde hair, yellow eyes"
}
```

### コスチューム別

```json
{
  "my_oc": {
    "0": "1girl, silver hair, red eyes, casual clothes",
    "1": "1girl, silver hair, red eyes, school uniform",
    "2": "1girl, silver hair, red eyes, maid outfit"
  }
}
```

- キー名はゆらぎ吸収マッチ（スペース/`_`/`-`/大文字小文字を無視）
- `costume_id` に対応するキーが無ければ `"0"` / `"base"` にフォールバック
- JSONに無いキャラは **名前そのもの** が出力される（従来どおり）
- 画像マッチングは常に「名前」側で行う（JSON展開前）

## Prompt Select List ノード

テキスト内の `{A|B|C}` グループ、または `Prompt JSON` ノードの辞書をセレクトメニューにして、選んだ1件を `output` に出力します。

1. `text` に入力する（または `text` を空にして `Prompt JSON` をつなぐ）
2. **「リストを更新」** を押す
3. セレクトから選ぶ

```
//コメント
{Gardevoir
|Lucario}

//コメント2
{Charizard
|Blaziken}
```

- グループは見出し付きで表示されます。見出しは直前のコメント行です（無ければ「グループN」）
- テキストを変更して更新すると、以前の一覧と選択は破棄されます（変更がなければ選択を維持）
- テキストを変更しても、更新ボタンを押すまで一覧と出力は変わりません
- `{ }` の外の行は対象外です
- 項目内の入れ子 `{A|B}` は `seed` でランダム解決します
- `text` に接続する場合は、文字列ノードを直接つないでください

## Prompt JSON ノード（2段セレクト対応）

キーワードと長いプロンプトの対応表をテキストに直接書きます（ファイルは作りません。内容はワークフローに保存されます）。
`prompt_dict` 出力を Prompt Select List の `prompt_dict` につなぎます。

```json
{
  "ORG": {
    "制服": "AAA",
    "水着": "BBB"
  },
  "KET": {
    "0": "CCC"
  }
}
```

- **2段セレクト自動作成**: Select List の `text` を空にして「リストを更新」を押すと、以下の2段セレクトを作成します
  - **キーワード**: 最上位のキー一覧（例: `ORG`, `KET`）が1行ずつ表示されます
  - **番号/名前**: 選んだキーワード配下の番号・名前（例: `制服`, `水着`）だけが表示されます。項目が1つしかないキーワードを選んだ場合は自動的に非表示になります
  - リストにはプロンプト本文（長いタグ文字列）は表示されず、キーワードと番号/名前のみがすっきり表示されます
- **テキストでのキーワード指定**: `text` に `{ORG|ORG:水着|KET}` のように書くこともできます
- 番号/名前を省略すると `"0"` を参照し、`"0"` が無ければ先頭の項目を使います
- JSONに無いキーワードはそのまま出力します
- 大文字小文字・スペース・`_`・`-` の違いは無視します
- `"KET": "CCC"` という短い書き方も使えます
- 値の編集は次の実行に反映されます。キーや番号/名前を増減したら「リストを更新」を押してください

## ライセンス

MIT
