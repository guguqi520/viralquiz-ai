# Website advertising privacy section — draft, 13 December 2026

**Prepared copy only, not adopted as the live privacy policy and not a statement
that ads or consent messages are live.** The website switches remain off, AdSense site approval is pending,
and the EU and US messages are drafts. This file does not modify `privacy.html`
or the existing translation files.
The current dashboard checkpoint is recorded in
[`web-ads-dashboard-evidence-20261213.json`](web-ads-dashboard-evidence-20261213.json).
Deploying disabled preparation code does not itself approve this copy for the
live privacy page or establish real-browser consent acceptance.

## Use at the reviewed release

- Each locale below supplies the same one-section addition: a heading and four
  paragraphs. Suggested future keys are `privacy_web_ads_title` and
  `privacy_web_ads_01` through `privacy_web_ads_04`; no keys are installed here.
- Give the published section `id="web-advertising"` in every locale. The
  prepared controller links to `privacy.html#web-advertising`.
- Publish only after the actual behavior matches the copy, including the
  functioning privacy-choice entry, withdrawal behavior, server entitlement
  guard, and non-personalized request setting (`NPA=1`). That setting is a planned
  runtime constraint; this text is not proof that it has been tested live.
- At that release, replace the existing claim that all third-party advertising
  is disabled. Preserve the separate support-payment, Stripe and account-policy
  text. Do not append contradictory advertising claims to the current page.
- The planned Google tag can be loaded with ad requests paused to display a
  consent message. Pausing requests and suppressing an ad do not establish that
  Google received no network request. The copy deliberately distinguishes these
  events. It makes no promise that non-personalized ads are cookie-free.
- The AdSense website flow is separate from the app's AdMob/Google Mobile Ads
  integration. Website configuration does not enable app ads or change an
  installed app release. These sections do not authorize a native release.
- The ten website locales below are distinct from the language selections in
  the Google consent-message drafts; verify the CMP's fallback language in the
  corresponding real browser before publication.
- The first prepared release only allows the US path when GoogleFC explicitly
  reports `DOES_NOT_APPLY` and GPP has no unknown applicable section. Applicable
  US-state privacy regions receive no advertising in this version. The US CMP
  draft is not evidence of actual advertising coverage. The GDPR path also
  requires strict consent and legitimate-interest checks. The copy's references
  to the required privacy state do not promise advertising in every region.

## Primary sources checked on 13 December 2026

1. [Google Privacy Policy](https://policies.google.com/privacy): technical data,
   identifiers, processing purposes and privacy controls.
2. [How Google uses information from sites or apps that use its services](https://policies.google.com/technologies/partner-sites):
   information shared by partner websites, cookies and user choices.
3. [Personalized and non-personalized ads — Google AdSense Help](https://support.google.com/adsense/answer/9007336?hl=en):
   non-personalized ads can still use cookies for frequency limits and aggregate
   reporting; requesting them does not remove applicable consent requirements.

The account-entitlement rules and the choice to skip ads when checks are
uncertain are ViralQuiz implementation requirements, not statements made by
Google. The wording below is original site copy, not quotations from Google.

## en

### Website advertising and privacy choices

Where website advertising is enabled, we request non-personalized ads through
Google AdSense. Google scripts may load to show and record your privacy choices
while ad requests remain paused; these scripts can contact Google even when no
ad is shown.

Google may receive your IP address, page address and browser/device information.
Cookies or similar technologies may be used for privacy choices, ad delivery,
measurement and fraud prevention. Non-personalized ads can still involve data
processing and cookies.

We request an ad only after checking your server-verified account rights and the
required privacy state. Active members and accounts with valid temporary or
permanent ad-free rights do not receive these ads. If a check fails or remains
uncertain, we skip the ad and free games remain available.

Use **Privacy choices** to review or withdraw your choices, where available.
Refusing consent does not remove access to free games. These website choices do
not enable advertising in the app. Any app integration of AdMob/Google Mobile
Ads uses separate in-app privacy controls.

[Google Privacy Policy](https://policies.google.com/privacy) ·
[How Google uses information from partner sites and apps](https://policies.google.com/technologies/partner-sites)

## zh-CN

### 网页广告与隐私选择

网页广告启用后，我们会通过 Google AdSense 请求非个性化广告。在广告请求仍暂停时，Google 脚本可能先加载，用于显示并记录你的隐私选择；即使没有显示广告，这些脚本也可能与 Google 通信。

Google 可能接收你的 IP 地址、网页地址及浏览器或设备信息。Cookie 或类似技术可能用于隐私选择、广告投放、效果衡量和防欺诈。非个性化广告仍可能涉及数据处理和 Cookie。

我们只会在核实服务器确认的账户权益及所需隐私状态后请求广告。有效会员，以及拥有有效临时或永久免广告权益的账户，不会收到这些广告。如果核实失败或状态仍不明确，我们会跳过广告，免费游戏仍可正常使用。

你可以通过可用的**隐私选择**入口查看或撤回选择。拒绝同意不会取消免费游戏的使用资格。网页上的这些选择不会启用 App 内广告。App 若接入 AdMob/Google Mobile Ads，会使用独立的 App 内隐私设置。

[Google 隐私政策](https://policies.google.com/privacy) ·
[Google 如何使用来自合作网站和应用的信息](https://policies.google.com/technologies/partner-sites)

## zh-TW

### 網頁廣告與隱私選擇

網頁廣告啟用後，我們會透過 Google AdSense 請求非個人化廣告。在廣告請求仍暫停時，Google 指令碼可能先載入，用於顯示並記錄你的隱私選擇；即使沒有顯示廣告，這些指令碼也可能與 Google 通訊。

Google 可能接收你的 IP 位址、網頁位址及瀏覽器或裝置資訊。Cookie 或類似技術可能用於隱私選擇、廣告投放、成效衡量和防詐騙。非個人化廣告仍可能涉及資料處理和 Cookie。

我們只會在核實伺服器確認的帳戶權益及所需隱私狀態後請求廣告。有效會員，以及擁有有效暫時或永久免廣告權益的帳戶，不會收到這些廣告。如果核實失敗或狀態仍不明確，我們會略過廣告，免費遊戲仍可正常使用。

你可以透過可用的**隱私選擇**入口查看或撤回選擇。拒絕同意不會取消免費遊戲的使用資格。網頁上的這些選擇不會啟用 App 內廣告。App 若整合 AdMob/Google Mobile Ads，會使用獨立的 App 內隱私設定。

[Google 隱私權政策](https://policies.google.com/privacy) ·
[Google 如何使用來自合作網站和應用程式的資訊](https://policies.google.com/technologies/partner-sites)

## id

### Iklan situs web dan pilihan privasi

Jika iklan situs web diaktifkan, kami meminta iklan yang tidak dipersonalisasi
melalui Google AdSense. Skrip Google dapat dimuat untuk menampilkan dan mencatat
pilihan privasi Anda saat permintaan iklan masih dijeda; skrip ini dapat
menghubungi Google meskipun tidak ada iklan yang ditampilkan.

Google dapat menerima alamat IP, alamat halaman, serta informasi browser atau
perangkat Anda. Cookie atau teknologi serupa dapat digunakan untuk pilihan
privasi, penayangan iklan, pengukuran, dan pencegahan penipuan. Iklan yang tidak
dipersonalisasi tetap dapat melibatkan pemrosesan data dan cookie.

Kami hanya meminta iklan setelah memeriksa hak akun Anda yang telah diverifikasi
server dan status privasi yang diperlukan. Anggota aktif serta akun dengan hak
bebas iklan sementara atau permanen yang masih berlaku tidak menerima iklan ini.
Jika pemeriksaan gagal atau statusnya belum pasti, kami melewati iklan dan
permainan gratis tetap tersedia.

Gunakan **Pilihan privasi** untuk meninjau atau menarik pilihan Anda, jika
tersedia. Menolak persetujuan tidak menghapus akses ke permainan gratis. Pilihan
di situs web ini tidak mengaktifkan iklan di aplikasi. Integrasi AdMob/Google
Mobile Ads di aplikasi menggunakan kontrol privasi tersendiri di dalam aplikasi.

[Kebijakan Privasi Google](https://policies.google.com/privacy) ·
[Cara Google menggunakan informasi dari situs dan aplikasi partner](https://policies.google.com/technologies/partner-sites)

## ko

### 웹사이트 광고 및 개인정보 보호 선택

웹사이트 광고가 활성화된 경우 Google AdSense를 통해 비개인 맞춤 광고를
요청합니다. 광고 요청이 일시중지된 상태에서도 개인정보 보호 선택을 표시하고
기록하기 위해 Google 스크립트가 로드될 수 있습니다. 이러한 스크립트는 광고가
표시되지 않을 때도 Google과 통신할 수 있습니다.

Google은 IP 주소, 페이지 주소, 브라우저 또는 기기 정보를 받을 수 있습니다.
쿠키 또는 유사한 기술은 개인정보 보호 선택, 광고 게재, 측정 및 사기 방지에
사용될 수 있습니다. 비개인 맞춤 광고에도 데이터 처리와 쿠키가 사용될 수
있습니다.

서버에서 검증한 계정 권한과 필요한 개인정보 보호 상태를 확인한 후에만 광고를
요청합니다. 유효한 멤버십이 있거나 유효한 임시 또는 영구 광고 제거 권한이
있는 계정에는 이러한 광고를 표시하지 않습니다. 확인에 실패하거나 상태가
불확실하면 광고를 건너뛰며 무료 게임은 계속 이용할 수 있습니다.

**개인정보 보호 선택** 메뉴가 제공되는 경우 이를 통해 선택을 확인하거나
철회할 수 있습니다. 동의를 거부해도 무료 게임 이용 권한은 유지됩니다.
웹사이트에서의 이러한 선택으로 앱 내 광고가 활성화되지는 않습니다. 앱에
AdMob/Google Mobile Ads가 통합되는 경우 별도의 앱 내 개인정보 보호 설정을
사용합니다.

[Google 개인정보처리방침](https://policies.google.com/privacy) ·
[Google이 파트너 사이트 및 앱의 정보를 사용하는 방법](https://policies.google.com/technologies/partner-sites)

## es

### Publicidad del sitio web y opciones de privacidad

Cuando la publicidad esté habilitada en el sitio web, solicitamos anuncios no
personalizados a través de Google AdSense. Los scripts de Google pueden cargarse
para mostrar y registrar tus opciones de privacidad mientras las solicitudes de
anuncios permanecen en pausa. Estos scripts pueden comunicarse con Google aunque
no se muestre ningún anuncio.

Google puede recibir tu dirección IP, la dirección de la página e información
sobre tu navegador o dispositivo. Las cookies o tecnologías similares pueden
utilizarse para las opciones de privacidad, la publicación de anuncios, la
medición y la prevención del fraude. Los anuncios no personalizados también
pueden implicar el tratamiento de datos y el uso de cookies.

Solo solicitamos un anuncio después de comprobar los derechos de tu cuenta
verificados por el servidor y el estado de privacidad requerido. Los miembros
con una membresía activa y las cuentas con derechos válidos de uso sin anuncios,
temporales o permanentes, no reciben estos anuncios. Si alguna comprobación falla
o sigue sin resolverse, omitimos el anuncio y los juegos gratuitos siguen
disponibles.

Utiliza **Opciones de privacidad** para revisar o revocar tus elecciones, cuando
esta opción esté disponible. Rechazar el consentimiento no elimina el acceso a
los juegos gratuitos. Estas opciones del sitio web no activan la publicidad en
la aplicación. Si la aplicación integra AdMob/Google Mobile Ads, esa integración
utiliza controles de privacidad independientes dentro de la aplicación.

[Política de Privacidad de Google](https://policies.google.com/privacy) ·
[Cómo usa Google la información de sitios y aplicaciones de sus partners](https://policies.google.com/technologies/partner-sites)

## pt-BR

### Publicidade no site e escolhas de privacidade

Quando a publicidade no site estiver ativada, solicitamos anúncios não
personalizados por meio do Google AdSense. Os scripts do Google podem ser
carregados para exibir e registrar suas escolhas de privacidade enquanto as
solicitações de anúncios permanecem pausadas. Esses scripts podem se comunicar
com o Google mesmo quando nenhum anúncio é exibido.

O Google pode receber seu endereço IP, o endereço da página e informações sobre
seu navegador ou dispositivo. Cookies ou tecnologias semelhantes podem ser
usados para escolhas de privacidade, veiculação de anúncios, medição e prevenção
de fraudes. Anúncios não personalizados também podem envolver o processamento de
dados e o uso de cookies.

Só solicitamos um anúncio após conferir os direitos da sua conta verificados
pelo servidor e o estado de privacidade necessário. Membros com acesso ativo e
contas com direitos válidos de uso sem anúncios, temporários ou permanentes, não
recebem esses anúncios. Se uma verificação falhar ou permanecer inconclusiva,
não solicitamos o anúncio e os jogos gratuitos continuam disponíveis.

Use **Escolhas de privacidade** para revisar ou revogar suas escolhas, quando
essa opção estiver disponível. Recusar o consentimento não remove o acesso aos
jogos gratuitos. Essas escolhas do site não ativam publicidade no aplicativo.
Se o aplicativo integrar AdMob/Google Mobile Ads, essa integração utiliza
controles de privacidade separados dentro do aplicativo.

[Política de Privacidade do Google](https://policies.google.com/privacy) ·
[Como o Google usa informações de sites e aplicativos parceiros](https://policies.google.com/technologies/partner-sites)

## ja

### ウェブサイトの広告とプライバシーの選択

ウェブサイトの広告が有効になっている場合、Google AdSense を通じてパーソナライズされていない広告をリクエストします。広告リクエストが一時停止されている間も、プライバシーに関する選択肢を表示し、選択内容を記録するために Google のスクリプトが読み込まれることがあります。広告が表示されていなくても、これらのスクリプトが Google と通信する場合があります。

Google は、お客様の IP アドレス、ページのアドレス、ブラウザや端末に関する情報を受け取る場合があります。Cookie や類似の技術は、プライバシーに関する選択、広告の配信、測定、不正行為の防止に使用される場合があります。パーソナライズされていない広告でも、データの処理や Cookie の使用が伴うことがあります。

広告をリクエストするのは、サーバーで検証されたアカウントの利用権限と、必要なプライバシーの状態を確認した後に限ります。有効なメンバーシップをお持ちの方や、有効な一時的または永久の広告非表示の権利があるアカウントには、これらの広告を表示しません。確認に失敗した場合や状態を確定できない場合は、広告をリクエストせず、無料ゲームは引き続き利用できます。

利用可能な場合は、**プライバシーの選択**から選択内容を確認したり、撤回したりできます。同意を拒否しても、無料ゲームへのアクセスは失われません。ウェブサイトでのこれらの選択によって、アプリ内の広告が有効になることはありません。アプリに AdMob/Google Mobile Ads を組み込む場合は、別のアプリ内プライバシー設定を使用します。

[Google プライバシーポリシー](https://policies.google.com/privacy) ·
[Google がパートナーのサイトやアプリから取得した情報を使用する方法](https://policies.google.com/technologies/partner-sites)

## de

### Werbung auf der Website und Datenschutzauswahl

Wenn Werbung auf der Website aktiviert ist, fordern wir über Google AdSense
nicht personalisierte Anzeigen an. Google-Skripte können geladen werden, um Ihre
Datenschutzauswahl anzuzeigen und zu speichern, während Anzeigenanfragen pausiert
bleiben. Diese Skripte können auch dann eine Verbindung zu Google herstellen,
wenn keine Anzeige eingeblendet wird.

Google kann Ihre IP-Adresse, die Adresse der Seite sowie Informationen zu Ihrem
Browser oder Gerät erhalten. Cookies oder ähnliche Technologien können für die
Datenschutzauswahl, die Anzeigenauslieferung, die Messung und die Betrugsprävention
verwendet werden. Auch nicht personalisierte Anzeigen können die Verarbeitung
von Daten und die Verwendung von Cookies umfassen.

Wir fordern eine Anzeige erst an, nachdem wir die vom Server bestätigten
Berechtigungen Ihres Kontos und den erforderlichen Datenschutzstatus geprüft
haben. Mitglieder mit einer aktiven Mitgliedschaft und Konten mit einem gültigen
vorübergehenden oder dauerhaften Anspruch auf Werbefreiheit erhalten diese
Anzeigen nicht. Wenn eine Prüfung fehlschlägt oder kein eindeutiges Ergebnis
liefert, lassen wir die Anzeige aus. Die kostenlosen Spiele bleiben verfügbar.

Unter **Datenschutzauswahl** können Sie Ihre Auswahl überprüfen oder widerrufen,
sofern diese Funktion verfügbar ist. Wenn Sie Ihre Einwilligung verweigern,
verlieren Sie dadurch nicht den Zugang zu den kostenlosen Spielen. Diese auf der
Website getroffenen Entscheidungen aktivieren keine Werbung in der App. Falls
AdMob/Google Mobile Ads in die App eingebunden wird, nutzt diese Integration
separate Datenschutzeinstellungen innerhalb der App.

[Datenschutzerklärung von Google](https://policies.google.com/privacy) ·
[So verwendet Google Informationen von Partnerwebsites und Apps](https://policies.google.com/technologies/partner-sites)

## fr

### Publicité sur le site web et choix de confidentialité

Lorsque la publicité est activée sur le site web, nous demandons des annonces
non personnalisées par l’intermédiaire de Google AdSense. Les scripts de Google
peuvent se charger pour afficher et enregistrer vos choix de confidentialité
pendant que les demandes d’annonces restent en pause. Ces scripts peuvent
communiquer avec Google même lorsqu’aucune annonce n’est affichée.

Google peut recevoir votre adresse IP, l’adresse de la page et des informations
sur votre navigateur ou votre appareil. Des cookies ou des technologies
similaires peuvent être utilisés pour les choix de confidentialité, la diffusion
des annonces, la mesure et la prévention de la fraude. Les annonces non
personnalisées peuvent également impliquer le traitement de données et
l’utilisation de cookies.

Nous ne demandons une annonce qu’après avoir contrôlé les droits de votre compte
vérifiés par le serveur et l’état de confidentialité requis. Les membres ayant
un accès actif et les comptes disposant de droits valides d’utilisation sans
publicité, temporaires ou permanents, ne reçoivent pas ces annonces. Si une
vérification échoue ou reste incertaine, nous ne demandons pas l’annonce et les
jeux gratuits restent disponibles.

Utilisez **Choix de confidentialité** pour consulter ou retirer vos choix,
lorsque cette option est disponible. Le refus du consentement ne supprime pas
l’accès aux jeux gratuits. Ces choix effectués sur le site web n’activent pas la
publicité dans l’application. Toute intégration d’AdMob/Google Mobile Ads dans
l’application utilise des paramètres de confidentialité distincts au sein de
celle-ci.

[Règles de confidentialité de Google](https://policies.google.com/privacy) ·
[Comment Google utilise les informations provenant des sites et applications partenaires](https://policies.google.com/technologies/partner-sites)
