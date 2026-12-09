# クイズセット追加ガイド（Automation / 手動追加用）

新しい問題セットを追加するには、**`data/sets/` フォルダに `.json` ファイルを 1 つ置くだけ**です。

- ローカルサーバー（`node server.js`）経由なら、ファイルを置いた瞬間に自動反映されます。
- 静的ホスティング（GitHub Pages 等）向けに一覧を更新したい場合は、次を実行してください：
  ```bash
  node scripts/build-manifest.js
  ```

## ファイル命名規則
`<mode>-<category>-<slug>.json`
例：`basic-circuits-rlc-transient.json` / `advanced-dac-02.json`

## JSON スキーマ（1ファイル = 1セット）

```json
{
  "id": "ユニークなセットID（例: basic-circuits-rc-transient-01）",
  "mode": "basic または advanced",
  "category": "circuits | electromagnetism | dac | speaker | amp | edrum | game",
  "title": "セットのタイトル",
  "createdAt": "YYYY-MM-DD",
  "diagram": "./assets/diagrams/basic-circuits-rc-transient.svg",
  "examPrompt": "（基礎モード推奨）元となる大学試験レベルの大問文。数式は $...$ を使用",
  "audioTip": "オーディオ・電子楽器・ゲームハード開発とのつながり（結果画面に表示）",
  "lesson": {
    "headline": "インプット解説の見出し",
    "summary": "問題に入る前に読む導入・全体イメージ（2〜4文）",
    "keyPoints": [
      {
        "title": "ポイント1の見出し",
        "formula": "数式があれば LaTeX（例: $v_C(t) = E(1 - e^{-t/RC})$、なければ省略可）",
        "body": "わかりやすい解説"
      }
    ],
    "roadmap": [
      "Step 1〜3: 基礎式を立てる",
      "Step 4〜7: 微分方程式を解く",
      "Step 8〜10: 初期条件と物理的意味を確認する"
    ]
  },
  "questions": [
    {
      "id": "ユニークな問題ID（例: rc-tr-q1）",
      "stepLabel": "（基礎モード推奨）Step 1 / 10：○○",
      "question": "問題文（数式は $...$）",
      "choices": [
        "正解の選択肢（インデックス0に置けばOK。プレイ時に自動シャッフルされます）",
        "ダミー選択肢1",
        "ダミー選択肢2",
        "ダミー選択肢3"
      ],
      "answer": 0,
      "explanation": "ちっちゃな解説（数式は $...$）"
    }
  ]
}
```
