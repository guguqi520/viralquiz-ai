/* Auth presentation only. Provider names identify sign-in, never store billing. */
(function(root){'use strict';
 const locales=['en','zh-CN','es','pt-BR','ja','de','fr'];
 const entries={
  methodsTitle:['Sign-in methods','登录方式','Métodos de inicio de sesión','Formas de entrar','ログイン方法','Anmeldemethoden','Modes de connexion'],
  securityTitle:['Account & security','账户与安全','Cuenta y seguridad','Conta e segurança','アカウントとセキュリティ','Konto & Sicherheit','Compte et sécurité'],
  signIn:['Sign in with {provider}','使用 {provider} 登录','Iniciar sesión con {provider}','Entrar com {provider}','{provider}でログイン','Mit {provider} anmelden','Se connecter avec {provider}'],
  link:['Link {provider}','绑定 {provider}','Vincular {provider}','Vincular {provider}','{provider}を連携','{provider} verknüpfen','Associer {provider}'],
  linked:['Linked','已绑定','Vinculado','Vinculado','連携済み','Verknüpft','Associé'],
  unavailable:['Not available yet','暂未开通','Aún no disponible','Ainda indisponível','まだ利用できません','Noch nicht verfügbar','Pas encore disponible'],
  cancel:['Cancel','取消','Cancelar','Cancelar','キャンセル','Abbrechen','Annuler'],
  workingSignIn:['Signing in with {provider}…','正在使用 {provider} 登录…','Iniciando sesión con {provider}…','Entrando com {provider}…','{provider}でログインしています…','Anmeldung mit {provider}…','Connexion avec {provider}…'],
  workingLink:['Linking {provider}…','正在绑定 {provider}…','Vinculando {provider}…','Vinculando {provider}…','{provider}を連携しています…','{provider} wird verknüpft…','Association de {provider}…'],
  cancelled:['Cancelled.','已取消。','Cancelado.','Cancelado.','キャンセルしました。','Abgebrochen.','Annulé.'],
  signInFailed:['Could not sign in. Please try again.','登录失败，请重试。','No se pudo iniciar sesión. Inténtalo de nuevo.','Não foi possível entrar. Tente novamente.','ログインできませんでした。もう一度お試しください。','Anmeldung fehlgeschlagen. Bitte versuche es erneut.','Connexion impossible. Veuillez réessayer.'],
  linkFailed:['Could not link this sign-in method. Please try again.','绑定失败，请重试。','No se pudo vincular este método de acceso. Inténtalo de nuevo.','Não foi possível vincular esta forma de acesso. Tente novamente.','ログイン方法を連携できませんでした。もう一度お試しください。','Diese Anmeldemethode konnte nicht verknüpft werden. Bitte versuche es erneut.','Impossible d’associer ce mode de connexion. Veuillez réessayer.'],
  existingAccountWarning:[
   'Already a member or have saved progress? Sign in to your existing account first, then link another sign-in method.',
   '已有会员或答题进度？请先登录原账户，再绑定其他登录方式。',
   '¿Ya tienes una membresía o progreso guardado? Primero inicia sesión en tu cuenta actual y luego vincula otro método de acceso.',
   'Já tem acesso Premium ou progresso salvo? Entre primeiro na sua conta existente e depois vincule outra forma de acesso.',
   '会員資格や保存済みの進み具合がある場合は、まず元のアカウントでログインしてから、別のログイン方法を連携してください。',
   'Hast du bereits eine Mitgliedschaft oder gespeicherte Fortschritte? Melde dich zuerst bei deinem bisherigen Konto an und verknüpfe dann eine weitere Anmeldemethode.',
   'Vous avez déjà un accès Premium ou une progression enregistrée ? Connectez-vous d’abord à votre compte existant, puis associez un autre mode de connexion.'
  ],
  linkWarning:[
   'Membership and progress belong to this account. Linking a sign-in method does not merge another account.',
   '会员和进度属于当前账户。绑定登录方式不会合并其他账户。',
   'La membresía y el progreso pertenecen a esta cuenta. Vincular un método de acceso no fusiona esta cuenta con otra.',
   'O acesso Premium e o progresso pertencem a esta conta. Vincular uma forma de acesso não une outra conta a esta.',
   '会員資格と進み具合は現在のアカウントに紐づいています。ログイン方法を連携しても、別のアカウントとは統合されません。',
   'Mitgliedschaft und Fortschritte gehören zu diesem Konto. Eine weitere Anmeldemethode führt keine anderen Konten zusammen.',
   'L’accès Premium et la progression sont liés à ce compte. Associer un mode de connexion ne fusionne pas ce compte avec un autre.'
  ],
  accountChanged:[
   'Your account changed. Reopen sign-in methods and try again.',
   '当前账户已变化，请重新打开登录方式后重试。',
   'La cuenta ha cambiado. Vuelve a abrir los métodos de acceso e inténtalo de nuevo.',
   'A conta mudou. Abra novamente as formas de acesso e tente outra vez.',
   'アカウントが変わりました。ログイン方法を開き直してお試しください。',
   'Dein Konto hat sich geändert. Öffne die Anmeldemethoden erneut und versuche es noch einmal.',
   'Le compte a changé. Rouvrez les modes de connexion et réessayez.'
  ],
  linkedElsewhere:[
   'This sign-in method is linked to another account. Sign in to that account or contact support.',
   '此登录方式已绑定其他账户。请登录那个账户，或联系支持。',
   'Este método de acceso está vinculado a otra cuenta. Inicia sesión en esa cuenta o contacta con soporte.',
   'Esta forma de acesso está vinculada a outra conta. Entre nessa conta ou fale com o suporte.',
   'このログイン方法は別のアカウントに連携されています。そのアカウントでログインするか、サポートにお問い合わせください。',
   'Diese Anmeldemethode ist mit einem anderen Konto verknüpft. Melde dich dort an oder kontaktiere den Support.',
   'Ce mode de connexion est associé à un autre compte. Connectez-vous à ce compte ou contactez l’assistance.'
  ]
 };
 let catalog=Object.freeze(Object.fromEntries(locales.map((locale,index)=>[
  locale,Object.freeze(Object.fromEntries(Object.entries(entries).map(([key,values])=>[key,values[index]])))
 ])));
 const localeExtras=root.VQNewLocales||(typeof module!=="undefined"&&module.exports?require("./i18n-new-locales.js"):null);
 catalog=localeExtras?.extend("socialAuth",catalog)||catalog;
 catalog=Object.freeze(Object.fromEntries(Object.entries(catalog).map(([locale,copy])=>[locale,Object.freeze(copy)])));
 root.VQLocale?.register('socialAuth',catalog);
 root.VQSocialAuthCopy=catalog;
 if(typeof module!=='undefined'&&module.exports)module.exports=catalog;
})(typeof window!=='undefined'?window:globalThis);
