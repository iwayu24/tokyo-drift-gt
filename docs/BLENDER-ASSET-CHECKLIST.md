# TOKYO DRIFT GT｜Blender素材制作チェックリスト

**制作済み・配置済み 125型／制作済み・未配置 0型／未完了 4項目。**

この一覧は [asset-inventory.json](./asset-inventory.json) から生成しています。対象は現在の7ステージで制作対象にしたオブジェクト。無限の候補すべてを網羅したという意味ではありません。

- 数え方：一つの用途・親ノードを1型と数える。部品、色違い、自動配置回数は加算しない。タクシーは灯具を備えた派生型。
- [x] はBlenderで制作し、ゲーム側に配置したもの。生成済みでも未配置ならチェックしない。
- 別エンジン用には、名前付き親ノード・メートル単位・GLB／編集用データを保存。既存の出所未確定モデルは同梱しない。

## 制作台帳

### 街頭設備

[ゲーム用GLB](../public/models/city-kit.glb) ／ [Blender生成ソース](../tools/build-city-kit.py)
- [x] バス停シェルター — `Shelter`｜東京・丸の内・銀座
- [x] 前かご付き自転車 — `Bicycle`｜東京・丸の内・銀座
- [x] 飲料自販機 — `Drinks`｜東京・丸の内・銀座
- [x] 赤い郵便ポスト — `PostBox`｜東京・丸の内・銀座
- [x] 路側制御盤 — `Utility`｜東京・丸の内・銀座
- [x] 歩行者案内標識 — `Wayfinder`｜東京・丸の内・銀座
- [x] 点字ブロック — `Tactile`｜東京・丸の内・銀座

### 搬入口・サービス設備

[ゲーム用GLB](../public/models/city-service-kit.glb) ／ [Blender生成ソース](../tools/build-city-service-kit.py)
- [x] 通い箱と木製パレット — `service_crates`｜東京・丸の内・銀座
- [x] 路側配電キャビネット — `service_cabinet`｜東京・丸の内・銀座
- [x] 室外機 — `service_condenser`｜東京・丸の内・銀座
- [x] 搬入かご台車 — `service_cart`｜東京・丸の内・銀座
- [x] 反射材付き車止め — `service_stop`｜東京・丸の内・銀座

### 銀座の植栽

[ゲーム用GLB](../public/models/ginza-planter.glb) ／ [Blender生成ソース](../tools/build-ginza-street-furniture.py)
- [x] 石製プランターと足元灯のセット — `ginza-planter`｜銀座

### 一般車

[ゲーム用GLB](../public/models/traffic.glb) ／ [Blender生成ソース](../tools/build-traffic.py)
- [x] セダン — `sedan`｜東京・丸の内・箱根・湘南・銀座・湾岸・富士・お台場（ステージにより交通の発生有無、距離によるLODが異なる。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] タクシー（セダン派生） — `sedan_taxi`｜東京・丸の内・箱根・湘南・銀座・湾岸・富士・お台場（ステージにより交通の発生有無、距離によるLODが異なる。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] 軽バン — `van`｜東京・丸の内・箱根・湘南・銀座・湾岸・富士・お台場（ステージにより交通の発生有無、距離によるLODが異なる。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] ハッチバック — `hatch`｜東京・丸の内・銀座（車種の出現はステージの道路幅に応じて制限。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] ステーションワゴン — `wagon`｜東京・丸の内・銀座（車種の出現はステージの道路幅に応じて制限。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] 小型路線バス — `bus`｜東京・丸の内・銀座（車種の出現はステージの道路幅に応じて制限。 近距離LODは独立回転ホイールと車内シート付き。）
- [x] 冷蔵配送車 — `delivery`｜東京・丸の内・銀座（車種の出現はステージの道路幅に応じて制限。 近距離LODは独立回転ホイールと車内シート付き。）

### 郊外・コース設備

[ゲーム用GLB](../public/models/scenic-kit.glb) ／ [Blender生成ソース](../tools/build-scenic-kit.py)
- [x] カーブミラー — `mountain_mirror`｜箱根
- [x] 湖畔の木製案内板 — `mountain_map`｜箱根
- [x] サーフボードラック — `coast_board_rack`｜湘南
- [x] 救助浮環マーカー — `coast_marker`｜湘南
- [x] 非常電話ボックス — `bay_callbox`｜湾岸
- [x] 反射板付き方向標 — `bay_chevron`｜湾岸
- [x] 雪の石灯籠 — `snow_lantern`｜富士
- [x] 雪道の反射ポール — `snow_guide`｜富士
- [x] 運営・計測ブース — `stunt_marshal`｜お台場
- [x] タイヤバリア — `stunt_barrier`｜お台場

### 建物・街区

[ゲーム用GLB](../public/models/city-buildings.glb) ／ [Blender生成ソース](../tools/build-city-buildings.py)
- [x] 段状の高層オフィス棟 — `AsterTower`｜東京・丸の内・銀座（既存街区の指定区画を差し替え。）
- [x] 角地の百貨店 — `NagiArcade`｜東京・丸の内・銀座（既存街区の指定区画を差し替え。）
- [x] 赤レンガの駅舎風建築 — `TokiHall`｜東京・丸の内・銀座（既存街区の指定区画を差し替え。）
- [x] 植栽テラス付き低層棟 — `MidoriCourt`｜東京・丸の内・銀座（既存街区の指定区画を差し替え。）

### 湘南の海岸設備

[ゲーム用GLB](../public/models/shonan-coast.glb) ／ [Blender生成ソース](../tools/build-shonan-coast.py)
- [x] 海岸の売店 — `beach_kiosk`｜湘南
- [x] 屋外シャワー — `beach_shower`｜湘南
- [x] ビーチ救護所 — `beach_aid`｜湘南
- [x] 海岸のロープ柵 — `beach_rope_fence`｜湘南
- [x] 海岸の階段 — `beach_steps`｜湘南
- [x] 港の係船柱 — `harbor_bollard`｜湘南

### 駅前と歩道の設備

[ゲーム用GLB](../public/models/city-details.glb) ／ [Blender生成ソース](../tools/build-city-details.py)
- [x] 地下鉄入口と階段 — `MetroStairs`｜東京・丸の内・銀座
- [x] 駐車場ゲート — `ParkingGate`｜東京・丸の内・銀座
- [x] 自動精算機 — `ParkingPay`｜東京・丸の内・銀座
- [x] 駅前二灯街灯 — `StationLantern`｜東京・丸の内・銀座
- [x] 消火栓 — `Hydrant`｜東京・丸の内・銀座
- [x] 植込み — `StationHedge`｜東京・丸の内・銀座
- [x] 分別ごみ箱 — `SortBin`｜東京・丸の内・銀座
- [x] 鋳造格子蓋の排水枡 — `DrainSump`｜東京・丸の内・銀座
- [x] 鋳造マンホール蓋 — `CastCover`｜東京・丸の内・銀座
- [x] タクシー乗り場 — `TaxiRank`｜銀座
- [x] 自転車駐輪ラックと標識 — `CycleRack`｜銀座

### 箱根・富士の設備

[ゲーム用GLB](../public/models/mountain-kit.glb) ／ [Blender生成ソース](../tools/build-mountain-kit.py)
- [x] 峠の道標 — `hakone_waypost`｜箱根
- [x] キロ程標 — `hakone_km1`｜箱根
- [x] 擁壁と排水側溝 — `hakone_retaining_drain`｜箱根
- [x] 防雪柵と雪壁 — `fuji_snow_fence`｜富士
- [x] 峠の休憩所 — `fuji_rest_hut`｜富士

### 湾岸・お台場の設備

[ゲーム用GLB](../public/models/harbor-kit.glb) ／ [Blender生成ソース](../tools/build-harbor-kit.py)
- [x] 遮音壁と点検通路 — `bay_acoustic_walk`｜湾岸
- [x] 大型方向案内板 — `bay_route_gantry`｜湾岸
- [x] ピット船着場デッキ — `pit_apron`｜お台場
- [x] 観客席とチェーンフェンス — `pit_grandstand`｜お台場
- [x] コース用コーンと補修用品台車 — `pit_service_cart`｜お台場
- [x] ピット設備とチーム用トレーラー — `pit_team_trailer`｜お台場

### 街路樹の樹種バリエーション

[ゲーム用GLB](../public/models/city-trees.glb) ／ [Blender生成ソース](../tools/build-city-trees.py)
- [x] ケヤキ — `street_zelkova`｜東京・丸の内・銀座
- [x] イチョウ — `street_ginkgo`｜東京・丸の内・銀座
- [x] 桜 — `street_cherry`｜東京・丸の内・銀座
- [x] 黒松 — `street_pine`｜東京・丸の内・銀座
- [x] 常緑低木 — `street_holly`｜東京・丸の内・銀座

### 交差点の信号設備

[ゲーム用GLB](../public/models/city-signals.glb) ／ [Blender生成ソース](../tools/build-city-signals.py)
- [x] 支持アーム付き信号柱 — `signal_mast`｜東京・丸の内・銀座
- [x] 庇と三灯の信号灯器 — `signal_head`｜東京・丸の内・銀座

### 山・雪・神社の造形

[ゲーム用GLB](../public/models/alpine-kit.glb) ／ [Blender生成ソース](../tools/build-alpine-kit.py)
- [x] 箱根の杉 — `hakone_cedar`｜箱根
- [x] 箱根の紅葉樹 — `hakone_maple`｜箱根
- [x] 落石防護ネット — `hakone_rock_net`｜箱根
- [x] 富士の鳥居と石段 — `fuji_gate_steps`｜富士
- [x] 手水舎 — `fuji_temizu`｜富士
- [x] 着雪した針葉樹 — `fuji_frost_fir`｜富士
- [x] 雪の低木 — `fuji_snow_bush`｜富士
- [x] 溶岩岩塊 — `fuji_lava_flow`｜富士

### 湘南の橋梁・展望・港湾

[ゲーム用GLB](../public/models/shonan-marina.glb) ／ [Blender生成ソース](../tools/build-shonan-marina.py)
- [x] 展望回廊付き灯台 — `marina_lighthouse`｜湘南
- [x] 沿岸の展望テラス — `marina_terrace`｜湘南
- [x] 橋桁と手すり — `marina_girder`｜湘南
- [x] 道路橋の橋台 — `marina_abutment`｜湘南
- [x] 港湾のヤシ — `marina_palm`｜湘南
- [x] 浜辺の植生 — `marina_dunes`｜湘南
- [x] ヨット — `marina_yacht`｜湘南
- [x] 浮桟橋 — `marina_pontoon`｜湘南
- [x] 防舷材 — `marina_fender`｜湘南

### 都市の建物・屋上・商店の造形

[ゲーム用GLB](../public/models/urban-frontages.glb) ／ [Blender生成ソース](../tools/build-urban-frontages.py)
- [x] 駅舎の別ウィング — `RailWing`｜東京・丸の内
- [x] 駅前ロータリーの環状植栽・灯具 — `RotaryGarden`｜東京・丸の内
- [x] ピロティ・入口付き連絡橋 — `SkyPortico`｜東京・丸の内
- [x] 屋上機械室と空調ダクト — `AirPlant`｜東京・丸の内・銀座
- [x] 百貨店の真鍮スクリーン外装 — `PearlFacade`｜銀座
- [x] 専門店2棟と路地 — `MarketAlley`｜銀座
- [x] 陶器の飾り棚 — `CeramicShelf`｜銀座
- [x] 鞄展示台 — `LeatherDisplay`｜銀座
- [x] 暖色のテナント看板 — `KiroSign`｜銀座
- [x] 寒色のテナント看板 — `AimuSign`｜銀座

### 湾岸のインフラとお台場のコース設備

[ゲーム用GLB](../public/models/port-kit.glb) ／ [Blender生成ソース](../tools/build-port-kit.py)
- [x] 料金所のブースとゲート — `port_etc_gate`｜湾岸
- [x] 横桁・支承・伸縮継手 — `port_bridge_joint`｜湾岸
- [x] トンネルの照明と退避通路 — `port_escape_gallery`｜湾岸
- [x] 橋の主塔とケーブル — `port_cable_tower`｜湾岸
- [x] 港湾コンテナ — `port_freight_box`｜湾岸
- [x] 荷役クレーン — `port_quay_crane`｜湾岸
- [x] 中央ジャンプ台の裏面補強トラス — `arena_ramp_truss`｜お台場（中央4台の共通寸法に合わせた装飾。斜め4台と大型2台は別モデル。）
- [x] 着地誘導灯 — `arena_landing_strip`｜お台場
- [x] 中央リング — `arena_ring_halo`｜お台場
- [x] 観覧車ゴンドラ — `arena_wheel_cabin`｜お台場
- [x] 観覧車の軸受部 — `arena_wheel_bearing`｜お台場

### 銀座の舗装修繕

[ゲーム用GLB](../public/models/ginza-repairs.glb) ／ [Blender生成ソース](../tools/build-ginza-repairs.py)
- [x] 矩形の配管埋め戻し — `ginza_utility_cut`｜銀座
- [x] 穴埋め補修 — `ginza_cold_patch`｜銀座
- [x] 帯状の切削舗装 — `ginza_resurface_strip`｜銀座
- [x] ひび割れた経年舗装 — `ginza_crack_mosaic`｜銀座

### お台場の異寸法ジャンプ台

[ゲーム用GLB](../public/models/arena-frames.glb) ／ [Blender生成ソース](../tools/build-arena-frames.py)
- [x] 斜めジャンプ台の側面トラスと床下梁 — `arena_diagonal_frame`｜お台場（斜め4台。）
- [x] 大型ジャンプ台の三段支柱と背面補強 — `arena_vault_frame`｜お台場（大型2台。）

### 箱根・富士の湖畔と吊橋

[ゲーム用GLB](../public/models/lakeside-kit.glb) ／ [Blender生成ソース](../tools/build-lakeside-kit.py)
- [x] 排水溝・輪止め付き湖畔駐車区画 — `hakone_pullout`｜箱根
- [x] 望遠鏡とベンチの展望デッキ — `hakone_belvedere`｜箱根
- [x] 鋼製主塔・補強リブ・ケーブルサドル — `hakone_portal`｜箱根
- [x] 吊橋の定着ブロック・アンカーボルト — `hakone_anchor`｜箱根
- [x] 吊橋の補剛桁・床版 — `hakone_truss`｜箱根（区間の中点が原点。）
- [x] 吊橋の主索 — `hakone_main_cable`｜箱根（区間の中点が原点。）
- [x] 吊橋の垂直吊材 — `hakone_drop_cable`｜箱根（区間の中点が原点。）
- [x] 防護柵の支柱・反射板 — `hakone_rail_post`｜箱根
- [x] 防護柵の巻き込み端末 — `hakone_rail_end`｜箱根
- [x] 積雪した湖岸の木道 — `fuji_boardwalk`｜富士
- [x] 湖岸の重なった氷板と吹き溜まり — `fuji_ice_shelf`｜富士
- [x] 氷結湖の枯れガマ群落 — `fuji_reeds`｜富士

## 今回完了したチェック項目

- [x] 湘南：海岸の売店・シャワー・救護所 — 海岸の売店、屋外シャワー、ビーチ救護所
- [x] 湘南：海岸フェンスと階段 — 海岸のロープ柵、海岸の階段
- [x] 東京・丸の内：地下鉄入口と階段 — 地下鉄入口と階段
- [x] 東京・丸の内：自動精算機と駐車場ゲート — 自動精算機、駐車場ゲート
- [x] 東京・丸の内：ごみ箱・植込み・排水枡 — 分別ごみ箱、植込み、鋳造格子蓋の排水枡
- [x] 東京・丸の内：駅前街灯・消火栓 — 駅前二灯街灯、消火栓
- [x] 銀座：マンホール・排水溝の鋳造蓋 — 鋳造マンホール蓋、鋳造格子蓋の排水枡
- [x] 銀座：タクシー乗り場 — タクシー乗り場
- [x] 銀座：自転車駐輪ラック・標識 — 自転車駐輪ラックと標識
- [x] 箱根：道標・キロ程標 — 峠の道標、キロ程標
- [x] 箱根：擁壁・排水側溝 — 擁壁と排水側溝
- [x] 富士：防雪柵と除雪後の雪壁 — 防雪柵と雪壁
- [x] 富士：峠の休憩所 — 峠の休憩所
- [x] 湾岸：大型方向案内板 — 大型方向案内板
- [x] 湾岸：遮音壁と点検通路 — 遮音壁と点検通路
- [x] お台場：観客席・チェーンフェンス — 観客席とチェーンフェンス
- [x] お台場：コース用コーン・補修用品 — コース用コーンと補修用品台車
- [x] お台場：ピット設備とチーム用トレーラー — ピット船着場デッキ、ピット設備とチーム用トレーラー
- [x] 全ステージ・横断：一般車の追加形状（ハッチバック、ワゴン、バス、配送車） — ハッチバック、ステーションワゴン、小型路線バス、冷蔵配送車
- [x] 東京・丸の内：街路樹の樹種違い — ケヤキ、イチョウ、桜、黒松、常緑低木
- [x] 東京・丸の内：信号灯と実寸支柱 — 庇と三灯の信号灯器、支持アーム付き信号柱
- [x] 箱根：杉・紅葉・斜面の落石ネット — 箱根の杉、箱根の紅葉樹、落石防護ネット
- [x] 富士：鳥居・石段・手水舎 — 富士の鳥居と石段、手水舎
- [x] 富士：雪をかぶった樹木と低木 — 着雪した針葉樹、雪の低木
- [x] 富士：山肌の岩塊・溶岩地形の近景 — 溶岩岩塊
- [x] 湘南：灯台・展望テラス — 展望回廊付き灯台、沿岸の展望テラス
- [x] 湘南：橋梁の桁・橋台・手すり — 橋桁と手すり、道路橋の橋台
- [x] 湘南：ヤシ・沿岸植生 — 港湾のヤシ、浜辺の植生
- [x] 湘南：ヨット・桟橋・防舷材（係船柱は制作・配置済み） — ヨット、浮桟橋、防舷材
- [x] 東京・丸の内：駅舎の別ウィングと駅前ロータリー — 駅舎の別ウィング、駅前ロータリーの環状植栽・灯具
- [x] 東京・丸の内：連絡橋・ピロティ・エントランス — ピロティ・入口付き連絡橋
- [x] 東京・丸の内：ビル屋上機械室とダクト — 屋上機械室と空調ダクト
- [x] 銀座：百貨店の別ファサード — 百貨店の真鍮スクリーン外装
- [x] 銀座：ショーウィンドウ用の商品・什器バリエーション — 陶器の飾り棚、鞄展示台
- [x] 銀座：間口の狭い専門店・路地裏 — 専門店2棟と路地
- [x] 銀座：文字・照明の違うテナント看板 — 暖色のテナント看板、寒色のテナント看板
- [x] 湾岸：料金所のブースとゲート — 料金所のブースとゲート
- [x] 湾岸：高架橋の桁・支承・伸縮継手 — 横桁・支承・伸縮継手
- [x] 湾岸：トンネルの照明と退避通路 — トンネルの照明と退避通路
- [x] 湾岸：橋の主塔・ケーブル — 橋の主塔とケーブル
- [x] 湾岸：港湾コンテナとクレーン — 港湾コンテナ、荷役クレーン
- [x] お台場：着地誘導灯と中央リング — 着地誘導灯、中央リング
- [x] お台場：観覧車のゴンドラと軸受部 — 観覧車ゴンドラ、観覧車の軸受部
- [x] 銀座：路面補修テクスチャの区画差 — 矩形の配管埋め戻し、穴埋め補修、帯状の切削舗装、ひび割れた経年舗装
- [x] お台場：ジャンプ台10台の支柱と裏面構造 — 中央ジャンプ台の裏面補強トラス、斜めジャンプ台の側面トラスと床下梁、大型ジャンプ台の三段支柱と背面補強
- [x] 箱根：湖畔の駐車・展望施設 — 排水溝・輪止め付き湖畔駐車区画、望遠鏡とベンチの展望デッキ
- [x] 箱根：吊橋の主塔・アンカー・補剛桁 — 鋼製主塔・補強リブ・ケーブルサドル、吊橋の定着ブロック・アンカーボルト、吊橋の補剛桁・床版、吊橋の主索、吊橋の垂直吊材
- [x] 箱根：ガードレールの端部と支柱 — 防護柵の巻き込み端末、防護柵の支柱・反射板
- [x] 富士：凍った水辺と遊歩道 — 積雪した湖岸の木道、湖岸の重なった氷板と吹き溜まり、氷結湖の枯れガマ群落
- [x] 全ステージ・横断：ホイールの独立回転と車内シート — セダン、タクシー（セダン派生）、軽バン、ハッチバック、ステーションワゴン、小型路線バス、冷蔵配送車

## 未制作・未検証のチェックリスト

近距離から見える物 → コース固有の目印 → 背景・LODの順に制作します。

### 東京・丸の内

### 銀座

### 箱根

### 湘南

### 湾岸

### 富士

### お台場

### 全ステージ・横断
- [ ] LOD別の実機GPUメモリ・描画負荷の計測（個別GLBの三角形数・材質数は集計済み）
- [ ] 他エンジンのインポート試験：Unity・Unreal（Godot 4.7.2は個別GLB 125点の読込確認済み）
- [ ] 四季・天候・昼夜の配置検証
- [ ] 低スペック端末でのFPS・フレーム時間計測

## 再利用・受け入れチェック

- [ ] 制作後、親ノード名・原点・大きさ・材質・出力ファイルを記録する。
- [ ] 編集用Blenderファイルを開けること、GLBに外部テクスチャ参照がないことを確認する。
- [ ] 対象ステージで描画、重なり、衝突範囲、昼夜の見え方を確認してから配置済みにする。
- [ ] 使用条件が不明な素材を再利用セットに混ぜない。

### 再利用セットに含めない既存ファイル
- `public/models/ferrari.glb`：既存モデル。今回のBlenderオリジナル制作・他ゲーム用配布物には含めない。
- `public/models/ferrari_ao.png`：既存車両の付随マップ。再利用セット対象外。
