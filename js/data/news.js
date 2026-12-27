"use strict";
/* News snapshot shipped with the site (GitHub Pages serves it as is).
   Updated weekly from JPCERT/CC and IPA primary sources. Newest first. */
ST.NEWS_STATIC = [
 {
  "id": "jpcert-at260042",
  "date": "2026-12-22",
  "org": "JPCERT/CC",
  "severity": "緊急",
  "title": "Movable Typeにおける複数の脆弱性（CVE-2026-139968、CVE-2026-144980、CVE-2026-150519、CVE-2026-154040）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260042.html",
  "summary": "シックス・アパートが12月22日に公表した、Movable Type の複数の脆弱性。悪用されると、任意の Perl コードが実行されたり、機微な情報が取得されたりするおそれがある。同社は、CVE-2026-144980 を悪用した攻撃を観測しているとしており、12月24日の追記で CVE-2026-139968 を悪用した攻撃も観測したとされた。",
  "points": [
   "対象: ソフトウェア版・Premium の 9.3.2 以前、9.0.12 以前、8.8.8 以前（Premium の2系は 2.20 以前）。Movable Type 5.1 以降のバージョンも影響を受けるとされる",
   "クラウド版は、12月22日のメンテナンスで修正済み",
   "対策: 修正版（Movable Type 9.3.3 / 9.0.13 / 8.8.9、Premium 9.3.3 / 9.0.13 / 2.21）へのアップデート",
   "早期の対策が難しい場合の緩和策: Data API の無効化、mt.cgi と mt-data-api.cgi へのアクセスの制限。ただし、管理画面の設定で Data API を無効にしても、認証されたシステム管理者は Data API にアクセスできるため、速やかなアップデートが推奨されている",
   "CVE-2026-150519 と CVE-2026-154040 について、注意喚起の本文に悪用の記述はない",
   "開発元が侵害調査の方法を公開しており、詳細は開発元の情報を確認する"
  ],
  "terms": [
   "rce",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-28"
 },
 {
  "id": "jpcert-at260041",
  "date": "2026-12-18",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "Node.js同梱のV8が実装するJSON.parse()におけるメモリ破損の脆弱性（CVE-2026-143945）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260041.html",
  "summary": "Node.js Project が12月18日（日本時間）に公表した、Node.js 同梱の V8 の JSON.parse() の脆弱性。認証されていない遠隔の攻撃者が細工した JSON を含むリクエストを送ると、プロセスのクラッシュ（サービス運用妨害）や、サーバー上での任意のコード実行が起こるおそれがある。特定の条件下で任意のコード実行が実証されているとされる。",
  "points": [
   "対象: Node.js 27.0.0-alpha.0.4.0 より前の27系、26.15.1 より前の26系。24系と22系は、影響を受けるコードを含まないため影響を受けない",
   "対策: 修正済みバージョンを、十分なテストのうえ速やかに適用し、更新後はすべての Node.js プロセスを再起動する",
   "Node.js Project は、この脆弱性に対する回避策を提供していない",
   "注意喚起の本文には、実際の攻撃での悪用が観測されたという記述はない",
   "Node.js を組み込んだ製品は、各製品の開発者が提供する情報を確認する"
  ],
  "terms": [
   "json",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-21"
 },
 {
  "id": "jpcert-at260040",
  "date": "2026-12-17",
  "org": "JPCERT/CC",
  "severity": "緊急",
  "title": "Cisco Secure Firewall ASAおよびSecure FTDにおけるヒープベースのバッファーオーバーフローの脆弱性（CVE-2026-131524）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260040.html",
  "summary": "Cisco が12月17日（日本時間）に公表した、ASA Software と FTD Software の VPN Web サーバーの脆弱性。認証されていない遠隔の攻撃者が細工した HTTP リクエストを送ると、サービス運用妨害（DoS）や、root 権限での任意のコード実行が起こるおそれがある。Cisco は2026年11月に悪用を確認しているとされる。",
  "points": [
   "影響を受ける条件: IKEv2 リモートアクセス VPN（クライアントサービスを使う構成）または SSL VPN が有効な場合",
   "対象: ASA Software 9.16〜9.24 系、FTD Software 7.0〜10.0 系の一部のバージョン。詳細は Cisco のアドバイザリや Cisco Software Checker で確認する",
   "対策: この脆弱性は2026年9月16日公開のセキュリティ強化リリースで修正済み。Cisco は、12月16日公表の SSL VPN の別の脆弱性も修正したバージョンへの更新を推奨している",
   "Cisco は、この脆弱性に対する回避策を提供していない",
   "JPCERT/CC は、影響を受けうる製品が国内で多数稼働していることを確認しているとしている"
  ],
  "terms": [
   "buffer-overflow",
   "vpn",
   "firewall",
   "rce",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-21"
 },
 {
  "id": "jpcert-at260039",
  "date": "2026-12-10",
  "org": "JPCERT/CC",
  "severity": "緊急",
  "title": ".NET Frameworkにおけるリモートコード実行が可能な脆弱性（CVE-2026-142748）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260039.html",
  "summary": "マイクロソフトが12月9日に公表した、.NET Framework の脆弱性。ASP.NET が有効な環境で、遠隔の第三者が認証なしに任意のコードを実行するおそれがある。実証コードの公開後、悪用が急速に拡大しているとされ、国内組織からも悪用の試みの観測や被害の報告があるという。",
  "points": [
   "対象: .NET Framework 4.8.1、4.8、4.7.2、4.7.1、4.7、4.6.2、3.5。.NET 5 以降と .NET Core は影響を受けない",
   "原因は ASP.NET のランタイムコンパイル処理で、IIS 上で ASP.NET が有効な環境や、同処理を使う製品（Exchange Server や SharePoint Server など）も影響を受けると報告されている",
   "報告された攻撃には、Webシェルの設置、ASP.NET の暗号鍵（machineKey）の窃取の試み、IIS サーバーへのランサムウェア展開の試みが含まれる",
   "対策: マイクロソフトの .NET Framework のセキュリティ更新プログラムを速やかに適用し、再起動する。すぐに適用できない場合は、アクセスを信頼できる接続元に制限する、WAF のルールを適用するなどの緩和策がある",
   "12月11日（JPCERT/CC）: 別の脆弱性 CVE-2026-105519（IIS 上の ASP.NET 環境で、フォーム認証と構成ファイルによるアクセス制限を使っている場合に影響）について、マイクロソフトが12月10日に定例外の更新プログラムを公開した。CVE-2026-142748 の更新を適用済みでも、影響を受ける環境には別途の更新が必要。2つの悪用に関連性を示す証拠は、現時点では確認されていないとされる",
   "12月11日（JPCERT/CC）: machineKey が窃取された場合は、対策の適用後も遠隔から任意のコードを実行されるおそれがあるため、侵害の可能性を否定できないときは、machineKey や web.config 内の認証情報などを変更することが推奨されている",
   "12月15日（JPCERT/CC）: AIエージェントを活用した攻撃フレームワークによる悪用も確認されているとして、今後も活発な悪用が続くことが懸念されている。JPCERT/CC は12月14日に、一部の事例（短時間で内部ネットワークへの侵入や情報窃取に至ったもの）の調査結果をブログで公開した",
   "12月15日（JPCERT/CC）: マイクロソフトによると、更新プログラムを適用した場合でも、IIS の再起動やアプリケーションプールのリサイクルだけでは不十分で、システム自体の再起動が必要。再起動されたかを確認するよう求められている"
  ],
  "terms": [
   "rce",
   "webshell",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-21"
 },
 {
  "id": "jpcert-at260038",
  "date": "2026-12-09",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "Adobe AcrobatおよびReaderの脆弱性（APSB26-204）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260038.html",
  "summary": "アドビが公開した Adobe Acrobat と Adobe Acrobat Reader の脆弱性情報（APSB26-204）。悪用したコンテンツをユーザーが開くと、任意のコードが実行されるなどのおそれがある。",
  "points": [
   "対象（Windows・macOS）: Acrobat と Acrobat Reader の Continuous 26.003.22182 以前、Acrobat 2024 Classic の 24.001.30429 以前",
   "対策: Continuous は 26.003.22210、2024 Classic は 24.001.30529 に更新する。メニューの「ヘルプ」から「アップデートの有無をチェック」で更新できる",
   "注意喚起の本文には、悪用に関する記述はない"
  ],
  "terms": [
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-14"
 },
 {
  "id": "jpcert-at260037",
  "date": "2026-12-09",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "2026年12月マイクロソフトセキュリティ更新プログラムに関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260037.html",
  "summary": "12月の定例セキュリティ更新。悪用されると、遠隔から任意のコードを実行されたり、権限を昇格されたりするおそれがある。月例の更新とは別に、悪用が確認されているとして2件の脆弱性が挙げられている。",
  "points": [
   "対策: Microsoft Update や Windows Update などで、セキュリティ更新プログラムを適用する",
   "悪用が確認されているとされる2件: Azure API Management の権限昇格（CVE-2026-139934）、Microsoft Exchange Server のなりすまし（CVE-2026-145693）",
   "CVE-2026-145693 の修正は今後公開予定で、それまでは緩和策の実施が求められている"
  ],
  "terms": [
   "patch",
   "zeroday",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-14"
 },
 {
  "id": "jpcert-at260036",
  "date": "2026-12-01",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "Movable TypeにおけるOSコマンドインジェクションの脆弱性（CVE-2026-125615）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260036.html",
  "summary": "シックス・アパートが12月1日に公表した、Movable Typeの脆弱性。悪用されると、遠隔の第三者が任意のOSコマンドを実行するおそれがある。同社は、この脆弱性を悪用した攻撃を観測しているとしている。",
  "points": [
   "対象: ソフトウェア版・Premium の 9.3.1 以前、9.0.11 以前、8.8.7 以前（Premium の MT8 系は 2.19 以前）。サポート終了版を含む 3.3 以降のすべてのバージョンが影響を受けるとされる",
   "クラウド版は、12月1日のメンテナンスで修正済み",
   "対策: 修正済みバージョンへのアップデート。早期の対策が難しい場合の回避策として、mt-wizard.cgi の削除が挙げられている",
   "開発元が侵害調査の方法を公開しており、詳細は開発元の情報を確認する",
   "12月10日（JPCERT/CC）: Movable Type をベースとした PowerCMS への影響について、アルファサードが情報を公表・更新している。PowerCMS を使っている場合は、同社の情報を確認し、速やかに対策を適用することが推奨されている"
  ],
  "terms": [
   "cmdi",
   "rce",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-12-14"
 },
 {
  "id": "rakuten-sec-2026-11-17",
  "date": "2026-11-17",
  "org": "楽天証券（公式発表）",
  "severity": "情報",
  "title": "楽天証券：テスト環境で管理していた顧客情報が漏えいしたおそれ（原因は調査中）",
  "url": "https://www.rakuten-sec.co.jp/web/info/info20261117-02.html",
  "summary": "テスト環境のシステム内で管理していた一部の情報が、外部に漏えいしたおそれがあるという発表。漏えいのおそれがある情報は、最大約447万口座分（氏名、住所、生年月日、連絡先、出金先口座、年収・金融資産の申告情報など）と、最大約1,125万口座分（部店・お客様コード、ログインIDのみ）。パスワード・暗証番号の漏えいや、本件に起因する不正取引は確認していないとされる。不正アクセスの原因と詳しい経緯は調査中で、未確定。",
  "points": [
   "公式発表: 11月16日に不正アクセスの可能性を検知して該当箇所を遮断・修正した。発表文は、11月11日にテスト環境の情報が漏えいしたおそれがあると記している（この日付が漏えいの時期か、確認した日かは、発表文からは断定できない）",
   "報道では、システム更新に伴い、テスト環境に実際の顧客情報を一定期間置いていたと伝えられている（原因そのものは未確定）",
   "利用者向け: 事業者を装った不審なメール・SMS・電話に注意し、URLを開かず個人情報を入力しない。パスキーの設定や、取引の一時停止設定も案内されている",
   "学習: 「テスト環境と本番データ」コースで一般化して扱っている"
  ],
  "terms": [
   "preprod-data",
   "data-masking",
   "incident-response"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "jpcert-at260035",
  "date": "2026-11-11",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "2026年11月マイクロソフトセキュリティ更新プログラムに関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260035.html",
  "summary": "11月の定例セキュリティ更新。Microsoft Outlook の脆弱性（CVE-2026-124194）は、細工されたメッセージファイルを開くと、通常出る警告なしに攻撃者のサーバーへ接続され、認証情報が漏えいするおそれがあり、マイクロソフトが悪用を確認済みと公表している。",
  "points": [
   "対策: Microsoft Update や Windows Update などで、セキュリティ更新プログラムを適用する",
   "CVE-2026-124194 は CWE-356（安全でない操作をユーザーに警告しない）に分類されている",
   "そのほかの対象は、マイクロソフトの公表情報で確認する"
  ],
  "terms": [
   "patch",
   "zeroday"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "ipa-jre-2026-10",
  "date": "2026-10-21",
  "org": "IPA",
  "severity": "注意",
  "title": "Oracle Java の脆弱性対策について(2026年10月)",
  "url": "https://www.ipa.go.jp/security/security-alert/2026/1021-jre.html",
  "summary": "Oracle Java の定例のセキュリティ更新。悪用されると、アプリケーションが異常終了したり、攻撃者にパソコンを制御されたりするおそれがあるとして、早急な更新が呼びかけられている。",
  "points": [
   "対策: Oracle の Java Downloads ページから最新版をインストールする",
   "対象: サポート中の Oracle Java SE 各版（8・11・17・21・25・26・27）",
   "2019年4月16日以降のリリースはライセンスが変わっており、商用利用ではライセンスの確認が必要"
  ],
  "terms": [
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "jpcert-at260034",
  "date": "2026-10-26",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "Brotliの境界外書き込みの脆弱性（CVE-2026-111497）に関する注意喚起",
  "url": "https://www.jpcert.or.jp/at/2026/at260034.html",
  "summary": "HTTP通信などで使われる圧縮ライブラリBrotliのC言語実装に、細工した圧縮データの展開で異常終了・情報漏えい・任意のコード実行につながるおそれがある脆弱性。",
  "points": [
   "影響: v1.2.0〜v1.2.1未満、v1.1.0〜v1.1.1未満、v1.0.3〜v1.0.10未満",
   "修正版: v1.2.1、v1.1.1、v1.0.10（Googleが2026年10月21日に公開）",
   "Node.jsなどBrotliを組み込んだ製品は、各開発者の情報も確認が必要"
  ],
  "terms": [
   "oob-write",
   "patch",
   "vulnerability"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "php2shell-2026-10",
  "date": "2026-10-22",
  "org": "JPCERT/CC・IPA",
  "severity": "注意",
  "title": "PHPにおける複数の脆弱性（CVE-2026-109618、CVE-2026-109619）",
  "url": "https://www.jpcert.or.jp/at/2026/at260033.html",
  "summary": "悪用されるとPHPの実行プロセスの権限で任意のコードを実行されるおそれがあるリモートコード実行の脆弱性。10月26日の更新で、悪用を主張する実証コードの公開や、悪用を試みる通信の観測報告が追記された。",
  "points": [
   "修正版: 10月22日時点は PHP 8.5.12、8.4.27、8.3.36、8.2.35 以降。11月19日にさらに新しい版（8.5.13、8.4.28、8.3.37、8.2.36）が公開され、JPCERT/CCは11月20日付で影響範囲をこれらより前の版へ更新した（最新の版へ更新するのが安全）",
   "PHP 8.1以前には修正版が提供されないため、サポート対象バージョンへの移行が推奨されている",
   "更新できない場合の緩和策は特定の攻撃経路への対処にとどまり、根本対策は更新（session.upload_progress.enabled=0 は、別の脆弱性 CVE-2026-115560 に関する案内で、本件の緩和策ではない）",
   "10月27日（IPA）: CISAのKEVカタログへの登録について追記とされていたが、JPCERT/CCの該当ページには記載がなく、未確認",
   "10月29日（JPCERT/CC）: あるファイアウォール製品で侵害の成功を示唆する痕跡が報告された。Linuxカーネルの権限昇格の脆弱性と組み合わせ、内部ネットワークへの横展開も試みられたとされる",
   "11月2日（IPA）: PHPはVPN機器やセキュリティアプライアンスのWeb画面などでも使われているため、製品開発者の対策情報を注視するよう追記",
   "11月20日（JPCERT/CC）: 11月19日にPHP 8.5.13、8.4.28、8.3.37、8.2.36が公開された。深刻度Criticalの7件を含む脆弱性が修正され、一部は既定の設定で使われる機能にも影響する。新たに公表された脆弱性について、実際の攻撃に悪用された情報は確認できていないとされる",
   "11月20日（JPCERT/CC）: 修正版では session.upload_progress.enabled が既定で無効になった。ただし設定で明示的に有効にしている場合はその設定が優先される"
  ],
  "terms": [
   "rce",
   "patch",
   "vulnerability",
   "kev",
   "lateral-movement"
  ],
  "verifiedAt": "2026-11-23"
 },
 {
  "id": "ipa-ms-2026-10",
  "date": "2026-10-14",
  "org": "IPA",
  "severity": "緊急",
  "title": "Microsoft 製品の脆弱性対策について(2026年10月)",
  "url": "https://www.ipa.go.jp/security/security-alert/2026/1014-ms.html",
  "summary": "10月の定例セキュリティ更新。Windows シェルのセキュリティ機能のバイパスの脆弱性（CVE-2026-96951）は、Microsoft社が悪用の事実を確認済みと公表している。",
  "points": [
   "Windows Updateで至急更新を適用する",
   "組織では更新プログラムを早期に展開する"
  ],
  "terms": [
   "patch",
   "zeroday"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "jpcert-at260030",
  "date": "2026-10-08",
  "org": "JPCERT/CC",
  "severity": "注意",
  "title": "直近で相次いでいる国内組織における不正アクセスに関する注意喚起（10月23日更新）",
  "url": "https://www.jpcert.or.jp/at/2026/at260030.html",
  "summary": "2026年9月前後から、国内組織で不正アクセスによる個人情報等の漏えいが相次いでいる。既知脆弱性の探索、API経由の不正操作、MetabaseのSQLインジェクション（CVE-2026-72898）、Webシェル設置、AIペンテスト基盤の悪用などの手口が挙げられた。",
  "points": [
   "公開スマホアプリを解析してAPIの接続先やキーを特定する手口が報告されている",
   "APIごとのレート制限、許可された利用者・HTTPメソッドだけを受け付けるアクセス制御を推奨",
   "APIトークンには最小限の権限と有効期限を設定し、漏えい時にすぐ無効化できるようにする",
   "従業員向けシステムやBIツールなど、不特定多数のアクセスを想定していないシステムも点検対象"
  ],
  "terms": [
   "api-abuse",
   "rate-limit",
   "access-control",
   "sqli",
   "webshell"
  ],
  "verifiedAt": "2026-11-22"
 },
 {
  "id": "ipa-10threats-2026",
  "date": "2026-01-29",
  "org": "IPA",
  "severity": "情報",
  "title": "情報セキュリティ10大脅威 2026",
  "url": "https://www.ipa.go.jp/security/10threats/10threats2026.html",
  "summary": "組織向けの1位は「ランサム攻撃による被害」、2位「サプライチェーンや委託先を狙った攻撃」、3位「AIの利用をめぐるサイバーリスク」。個人向けは順位なしで10項目。",
  "points": [
   "個人向けには、フィッシング、サポート詐欺（偽警告）、スマホ決済の不正利用などが含まれる"
  ],
  "terms": [
   "ransomware",
   "supply-chain",
   "ddos",
   "bec",
   "phishing",
   "support-scam"
  ],
  "verifiedAt": "2026-11-22"
 }
];
