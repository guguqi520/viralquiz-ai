/* Coarse age declarations, not date-of-birth collection or verified age. */
(function(root){"use strict";if(!root.VQLocale)return;
const catalog={
en:{
 privacyUpdated:"Last updated: 12 December 2026.",privacyTitle:"Age groups and email choices",
 privacyBody:"ViralQuiz accounts are for people aged 13 and over. During email-code sign-in, we ask you to select an age group. Choosing Under 13 stops the code request. After your email address is verified, we save your declared age group (13–17 or 18 or over), the time of your declaration and the applicable policy version with your account. This is self-declared information; it does not verify your actual age. We do not ask for a date of birth or identity documents for this declaration.",
 privacyMarketing:"Promotional email is available only if you declare that you are 18 or over and separately select and save the marketing checkbox. Accounts with no age declaration, and those declared as 13–17, cannot opt in. If the age requirement is no longer met, promotional email consent is paused. Changing your age group does not automatically subscribe you or restore a previous opt-in. Sign-in and account-service emails are separate from marketing.",
 privacyRetention:"You can update your declared age group in My account. The declaration and related consent history follow the account, preference and consent retention and deletion rules below.",
 group:"Your age group",choose:"Choose an age group",under13:"Under 13",teen:"13–17",adult:"18 or over",
 purpose:"Your age group helps set account and email options. No date of birth is needed.",
 chooseRequired:"Choose your age group to continue.",blocked:"ViralQuiz accounts are for ages 13 and over. No sign-in email was requested.",
 unavailable:"Email preferences are unavailable right now. Your account and games still work.",
 teenOff:"Promotional emails are off for players under 18.",adultOptional:"Promotional emails are optional. Choose the checkbox only if you want them.",
 beforeOptIn:"Choose your age group before opting in to promotional emails.",
 surveySaved:"Your game preferences are saved. Email preferences are unavailable right now."
},
"zh-CN":{
 privacyUpdated:"最后更新：2026 年 12 月 12 日。",privacyTitle:"年龄组与邮件选择",
 privacyBody:"ViralQuiz 账户面向 13 岁及以上用户。使用邮箱验证码登录时，我们会请你选择年龄组；选择“未满 13 岁”会停止请求验证码。邮箱验证通过后，我们会在账户中保存你自报的年龄组（13–17 岁或 18 岁及以上）、声明时间及适用的政策版本。这些信息由你自行声明，并不代表我们已核实你的真实年龄。此声明不要求提供出生日期或身份证明文件。",
 privacyMarketing:"只有自报年满 18 岁，并另行勾选及保存营销邮件选项的用户，才能订阅推广邮件。尚未声明年龄或自报为 13–17 岁的账户不能订阅。如果不再符合年龄条件，推广邮件同意状态会暂停。更改年龄组不会自动订阅，也不会恢复以前的订阅同意。登录验证和账户服务邮件与营销邮件分开处理。",
 privacyRetention:"你可以在“我的账户”中更新自报的年龄组。年龄声明和相关同意记录适用下方关于账户、偏好及同意记录的保存与删除规则。",
 group:"你的年龄组",choose:"请选择年龄组",under13:"未满 13 岁",teen:"13–17 岁",adult:"18 岁及以上",
 purpose:"年龄组用于设置账户和邮件选项，无需提供出生日期。",
 chooseRequired:"请选择年龄组后继续。",blocked:"ViralQuiz 账户仅限 13 岁及以上用户使用。未请求发送登录邮件。",
 unavailable:"邮件偏好暂不可用，账户和游戏仍可正常使用。",
 teenOff:"未满 18 岁的玩家不接收推广邮件。",adultOptional:"推广邮件为自愿订阅，只有想接收时才勾选。",
 beforeOptIn:"订阅推广邮件前，请先选择年龄组。",surveySaved:"游戏偏好已保存，邮件偏好暂不可用。"
},
es:{
 privacyUpdated:"Última actualización: 12 de diciembre de 2026.",privacyTitle:"Grupos de edad y preferencias de correo",
 privacyBody:"Las cuentas de ViralQuiz son para personas de 13 años o más. Al iniciar sesión con un código por correo, te pedimos que elijas un grupo de edad. Elegir Menos de 13 años detiene la solicitud del código. Tras verificar tu correo, guardamos en tu cuenta el grupo de edad que declaras (13–17 años o 18 años o más), la fecha y hora de la declaración y la versión de la política aplicable. Es información declarada por ti; no verifica tu edad real. Para esta declaración no pedimos tu fecha de nacimiento ni documentos de identidad.",
 privacyMarketing:"Solo puedes suscribirte a correos promocionales si declaras tener 18 años o más y, por separado, marcas y guardas la casilla de publicidad. Las cuentas sin una declaración de edad o que declaran tener 13–17 años no pueden suscribirse. Si dejas de cumplir el requisito de edad, se suspende el consentimiento para estos correos. Cambiar de grupo de edad no te suscribe automáticamente ni restablece un consentimiento anterior. Los correos de acceso y de servicio de la cuenta son independientes de la publicidad.",
 privacyRetention:"Puedes actualizar el grupo de edad que declaras en Mi cuenta. La declaración y el historial de consentimiento relacionado siguen las reglas de conservación y eliminación de cuentas, preferencias y consentimientos que se indican a continuación.",
 group:"Tu grupo de edad",choose:"Elige un grupo de edad",under13:"Menos de 13 años",teen:"13–17 años",adult:"18 años o más",
 purpose:"Tu grupo de edad ayuda a configurar la cuenta y los correos. No necesitas indicar tu fecha de nacimiento.",
 chooseRequired:"Elige tu grupo de edad para continuar.",blocked:"Las cuentas de ViralQuiz son para personas de 13 años o más. No se ha solicitado ningún correo de acceso.",
 unavailable:"Las preferencias de correo no están disponibles ahora. Tu cuenta y los juegos siguen funcionando.",
 teenOff:"Los menores de 18 años no reciben correos promocionales.",adultOptional:"Los correos promocionales son opcionales. Marca la casilla solo si quieres recibirlos.",
 beforeOptIn:"Elige tu grupo de edad antes de suscribirte a correos promocionales.",surveySaved:"Tus preferencias de juego se han guardado. Las preferencias de correo no están disponibles ahora."
},
"pt-BR":{
 privacyUpdated:"Última atualização: 12 de dezembro de 2026.",privacyTitle:"Faixa etária e preferências de e-mail",
 privacyBody:"As contas do ViralQuiz são para pessoas com 13 anos ou mais. Ao entrar com um código por e-mail, pedimos que você selecione uma faixa etária. Escolher Menos de 13 anos interrompe a solicitação do código. Depois de verificar seu e-mail, salvamos na sua conta a faixa etária declarada (13–17 anos ou 18 anos ou mais), a data e a hora da declaração e a versão da política aplicável. Essa informação é autodeclarada e não confirma sua idade real. Não pedimos data de nascimento nem documentos de identidade para essa declaração.",
 privacyMarketing:"Você só pode receber e-mails promocionais se declarar ter 18 anos ou mais e, separadamente, marcar e salvar a opção de marketing. Contas sem declaração de idade ou que declaram 13–17 anos não podem se inscrever. Se o requisito de idade deixar de ser atendido, o consentimento para esses e-mails será suspenso. Alterar a faixa etária não inscreve você automaticamente nem restaura um consentimento anterior. E-mails de acesso e de serviço da conta são independentes do marketing.",
 privacyRetention:"Você pode atualizar a faixa etária declarada em Minha conta. A declaração e o histórico de consentimento relacionado seguem as regras de retenção e exclusão de contas, preferências e consentimentos descritas abaixo.",
 group:"Sua faixa etária",choose:"Escolha uma faixa etária",under13:"Menos de 13 anos",teen:"13–17 anos",adult:"18 anos ou mais",
 purpose:"Sua faixa etária ajuda a definir as opções da conta e dos e-mails. Não precisamos da sua data de nascimento.",
 chooseRequired:"Escolha sua faixa etária para continuar.",blocked:"As contas do ViralQuiz são para pessoas com 13 anos ou mais. Nenhum e-mail de acesso foi solicitado.",
 unavailable:"As preferências de e-mail estão indisponíveis no momento. Sua conta e os jogos continuam funcionando.",
 teenOff:"Jogadores menores de 18 anos não recebem e-mails promocionais.",adultOptional:"E-mails promocionais são opcionais. Marque a caixa apenas se quiser recebê-los.",
 beforeOptIn:"Escolha sua faixa etária antes de se inscrever para receber e-mails promocionais.",surveySaved:"Suas preferências de jogo foram salvas. As preferências de e-mail estão indisponíveis no momento."
},
ja:{
 privacyUpdated:"最終更新日：2026年12月12日。",privacyTitle:"年齢層とメールの設定",
 privacyBody:"ViralQuizのアカウントは13歳以上の方が対象です。メールの確認コードでログインする際に、年齢層を選択していただきます。「13歳未満」を選択すると、コードの送信依頼は行われません。メールアドレスの確認後、申告した年齢層（13～17歳または18歳以上）、申告日時、適用されるポリシーの版をアカウントに保存します。これは自己申告の情報であり、実際の年齢を確認したことを意味しません。この申告のために生年月日や本人確認書類を求めることはありません。",
 privacyMarketing:"案内・特典メールを申し込めるのは、18歳以上と申告し、別途メール受信のチェックボックスを選択して保存した方のみです。年齢を申告していないアカウントや13～17歳と申告したアカウントは申し込めません。年齢の条件を満たさなくなった場合、これらのメールへの同意は停止されます。年齢層を変更しても、自動的に申し込まれたり、以前の同意が復活したりすることはありません。ログインやアカウント運用に必要なメールは、案内・特典メールとは別に扱われます。",
 privacyRetention:"申告した年齢層は「マイアカウント」で更新できます。年齢の申告と関連する同意履歴には、以下のアカウント、設定、同意記録の保存と削除に関するルールが適用されます。",
 group:"年齢層",choose:"年齢層を選択",under13:"13歳未満",teen:"13～17歳",adult:"18歳以上",
 purpose:"年齢層に応じてアカウントとメールの設定を行います。生年月日は不要です。",
 chooseRequired:"年齢層を選択して続けてください。",blocked:"ViralQuizのアカウントは13歳以上の方が対象です。ログインメールは送信依頼されていません。",
 unavailable:"現在メールの設定を利用できません。アカウントとゲームは引き続き利用できます。",
 teenOff:"18歳未満のプレイヤーには案内・特典メールを送りません。",adultOptional:"案内・特典メールの受信は任意です。希望する場合のみチェックしてください。",
 beforeOptIn:"案内・特典メールを申し込む前に年齢層を選択してください。",surveySaved:"ゲームの設定を保存しました。現在メールの設定は利用できません。"
},
de:{
 privacyUpdated:"Zuletzt aktualisiert: 12. Dezember 2026.",privacyTitle:"Altersgruppe und E-Mail-Einstellungen",
 privacyBody:"ViralQuiz-Konten sind für Personen ab 13 Jahren bestimmt. Bei der Anmeldung mit einem E-Mail-Code bitten wir dich, eine Altersgruppe auszuwählen. Bei der Auswahl Unter 13 Jahren wird kein Code angefordert. Nach der Bestätigung deiner E-Mail-Adresse speichern wir die von dir angegebene Altersgruppe (13–17 Jahre oder mindestens 18 Jahre), den Zeitpunkt der Angabe und die geltende Version dieser Richtlinie in deinem Konto. Die Angaben stammen von dir selbst und stellen keine Überprüfung deines tatsächlichen Alters dar. Dafür verlangen wir weder ein Geburtsdatum noch Ausweisdokumente.",
 privacyMarketing:"Werbe-E-Mails kannst du nur abonnieren, wenn du angibst, mindestens 18 Jahre alt zu sein, und zusätzlich das Kästchen für Werbe-E-Mails markierst und speicherst. Konten ohne Altersangabe oder mit der Angabe 13–17 Jahre können keine Werbe-E-Mails abonnieren. Wenn die Altersvoraussetzung nicht mehr erfüllt ist, wird die Einwilligung für diese E-Mails ausgesetzt. Eine Änderung der Altersgruppe abonniert nicht automatisch Werbe-E-Mails und stellt eine frühere Einwilligung nicht wieder her. E-Mails zur Anmeldung und Kontoverwaltung sind von Werbung getrennt.",
 privacyRetention:"Du kannst deine angegebene Altersgruppe unter Mein Konto aktualisieren. Für die Angabe und die zugehörigen Einwilligungsnachweise gelten die unten beschriebenen Regeln zur Aufbewahrung und Löschung von Konten, Einstellungen und Einwilligungen.",
 group:"Deine Altersgruppe",choose:"Altersgruppe auswählen",under13:"Unter 13 Jahren",teen:"13–17 Jahre",adult:"18 Jahre oder älter",
 purpose:"Deine Altersgruppe hilft bei den Konto- und E-Mail-Einstellungen. Ein Geburtsdatum ist nicht nötig.",
 chooseRequired:"Wähle deine Altersgruppe aus, um fortzufahren.",blocked:"ViralQuiz-Konten sind für Personen ab 13 Jahren. Es wurde keine Anmelde-E-Mail angefordert.",
 unavailable:"Die E-Mail-Einstellungen sind gerade nicht verfügbar. Dein Konto und die Spiele funktionieren weiterhin.",
 teenOff:"Personen unter 18 Jahren erhalten keine Werbe-E-Mails.",adultOptional:"Werbe-E-Mails sind freiwillig. Markiere das Kästchen nur, wenn du sie erhalten möchtest.",
 beforeOptIn:"Wähle deine Altersgruppe aus, bevor du Werbe-E-Mails abonnierst.",surveySaved:"Deine Spieleinstellungen wurden gespeichert. Die E-Mail-Einstellungen sind gerade nicht verfügbar."
},
fr:{
 privacyUpdated:"Dernière mise à jour : 12 décembre 2026.",privacyTitle:"Tranche d’âge et préférences d’e-mail",
 privacyBody:"Les comptes ViralQuiz sont destinés aux personnes de 13 ans et plus. Lors d’une connexion par code reçu par e-mail, nous vous demandons de choisir une tranche d’âge. Le choix Moins de 13 ans interrompt la demande de code. Après vérification de votre adresse e-mail, nous enregistrons dans votre compte la tranche d’âge déclarée (13–17 ans ou 18 ans et plus), la date et l’heure de la déclaration ainsi que la version de la politique applicable. Ces informations sont déclaratives et ne constituent pas une vérification de votre âge réel. Nous ne demandons ni date de naissance ni pièce d’identité pour cette déclaration.",
 privacyMarketing:"Vous pouvez vous abonner aux e-mails promotionnels uniquement si vous déclarez avoir 18 ans ou plus et cochez puis enregistrez séparément la case prévue à cet effet. Les comptes sans déclaration d’âge ou déclarés comme ayant 13–17 ans ne peuvent pas s’abonner. Si la condition d’âge n’est plus remplie, le consentement à ces e-mails est suspendu. Un changement de tranche d’âge ne vous abonne pas automatiquement et ne rétablit pas un consentement antérieur. Les e-mails de connexion et de gestion du compte sont distincts des e-mails promotionnels.",
 privacyRetention:"Vous pouvez modifier votre tranche d’âge déclarée dans Mon compte. La déclaration et l’historique de consentement associé suivent les règles de conservation et de suppression des comptes, préférences et consentements présentées ci-dessous.",
 group:"Votre tranche d’âge",choose:"Choisissez une tranche d’âge",under13:"Moins de 13 ans",teen:"13–17 ans",adult:"18 ans ou plus",
 purpose:"Votre tranche d’âge aide à définir les options du compte et des e-mails. Aucune date de naissance n’est nécessaire.",
 chooseRequired:"Choisissez votre tranche d’âge pour continuer.",blocked:"Les comptes ViralQuiz sont réservés aux personnes de 13 ans et plus. Aucun e-mail de connexion n’a été demandé.",
 unavailable:"Les préférences d’e-mail sont indisponibles pour le moment. Votre compte et les jeux fonctionnent toujours.",
 teenOff:"Les joueurs de moins de 18 ans ne reçoivent pas d’e-mails promotionnels.",adultOptional:"Les e-mails promotionnels sont facultatifs. Cochez la case uniquement si vous souhaitez les recevoir.",
 beforeOptIn:"Choisissez votre tranche d’âge avant de vous abonner aux e-mails promotionnels.",surveySaved:"Vos préférences de jeu ont été enregistrées. Les préférences d’e-mail sont indisponibles pour le moment."
}
};root.VQLocale.register("age",catalog);
})(typeof window!=="undefined"?window:globalThis);
