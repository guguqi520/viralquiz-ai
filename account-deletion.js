/* Authenticated deletion request and restricted operator queue. No erasure or mail. */
(() => {"use strict";
const languages=["en","zh-CN","es","pt-BR","ja","de","fr"];
const copy={
intro:["Sign in to submit a request to delete your account and its associated personal data. You do not need to reinstall the app.","登录后即可提交删除账户及相关个人资料的申请，无需重新安装应用。","Inicia sesión para solicitar la eliminación de tu cuenta y sus datos personales. No necesitas reinstalar la aplicación.","Entre para solicitar a exclusão da sua conta e dos dados pessoais associados. Não é necessário reinstalar o aplicativo.","ログインして、アカウントと関連する個人データの削除を申請できます。アプリの再インストールは不要です。","Melde dich an, um die Löschung deines Kontos und der zugehörigen personenbezogenen Daten zu beantragen. Eine Neuinstallation ist nicht nötig.","Connectez-vous pour demander la suppression de votre compte et des données personnelles associées. Il n’est pas nécessaire de réinstaller l’application."],
heading:["Submit a deletion request","提交账户删除申请","Enviar una solicitud de eliminación","Enviar solicitação de exclusão","アカウント削除を申請","Kontolöschung beantragen","Demander la suppression du compte"],
signIn:["Sign in to continue","登录后继续","Iniciar sesión para continuar","Entrar para continuar","ログインして続ける","Zum Fortfahren anmelden","Se connecter pour continuer"],
signInHelp:["Use the normal sign-in flow to verify the account you want deleted. No request is submitted just by opening this page.","请通过正常登录验证要删除的账户。仅打开此页面不会提交申请。","Usa el acceso habitual para verificar la cuenta que deseas eliminar. Abrir esta página no envía una solicitud.","Use o acesso normal para verificar a conta que deseja excluir. Abrir esta página não envia uma solicitação.","通常のログインで削除するアカウントを確認してください。このページを開くだけでは申請されません。","Bestätige über die normale Anmeldung, welches Konto gelöscht werden soll. Das Öffnen dieser Seite sendet keinen Antrag.","Utilisez la connexion habituelle pour vérifier le compte à supprimer. Ouvrir cette page n’envoie aucune demande."],
timeframe:["We normally process requests within 30 days. Your receipt shows the target date. We will email confirmation after deletion is complete.","我们通常在 30 天内处理申请，回执会显示预计完成日期。删除完成后，我们会发送确认邮件。","Normalmente tramitamos las solicitudes en un plazo de 30 días. El comprobante indica la fecha prevista. Te confirmaremos por correo la eliminación completada.","Normalmente processamos as solicitações em até 30 dias. O comprovante mostra a data prevista. Enviaremos a confirmação por e-mail após concluir a exclusão.","通常は30日以内に対応します。受付票に対応予定日を表示し、削除完了後に確認メールを送信します。","Wir bearbeiten Anträge normalerweise innerhalb von 30 Tagen. Der Beleg zeigt den Zieltermin. Nach Abschluss bestätigen wir die Löschung per E-Mail.","Nous traitons normalement les demandes sous 30 jours. Le reçu indique la date prévue. Nous confirmerons la suppression par e-mail une fois terminée."],
confirm:["I request deletion of my currently signed-in account and its associated personal data. I understand that subscription renewal must be cancelled separately.","我申请删除当前登录的账户及相关个人资料，并理解订阅续费需要另外取消。","Solicito eliminar la cuenta con la que he iniciado sesión y sus datos personales. Entiendo que debo cancelar por separado la renovación de la suscripción.","Solicito a exclusão da conta conectada e de seus dados pessoais. Entendo que a renovação da assinatura deve ser cancelada separadamente.","現在ログインしているアカウントと関連する個人データの削除を申請します。定期購入の更新は別途解約する必要があることを理解しました。","Ich beantrage die Löschung des aktuell angemeldeten Kontos und der zugehörigen personenbezogenen Daten. Die Aboverlängerung muss ich separat kündigen.","Je demande la suppression du compte actuellement connecté et de ses données personnelles. Je comprends que le renouvellement de l’abonnement doit être annulé séparément."],
submit:["Submit deletion request","提交删除申请","Enviar solicitud de eliminación","Enviar solicitação de exclusão","削除申請を送信","Löschantrag absenden","Envoyer la demande de suppression"],
working:["Please wait…","请稍候…","Espera…","Aguarde…","処理中…","Bitte warten…","Veuillez patienter…"],
loading:["Checking your sign-in and request status…","正在核实登录和申请状态…","Comprobando el acceso y el estado de tu solicitud…","Verificando o acesso e o status da solicitação…","ログインと申請状況を確認中…","Anmeldung und Antragsstatus werden geprüft…","Vérification de la connexion et de la demande…"],
empty:["No pending deletion request for this account.","此账户目前没有待处理的删除申请。","Esta cuenta no tiene solicitudes de eliminación pendientes.","Esta conta não tem solicitação de exclusão pendente.","このアカウントに未処理の削除申請はありません。","Für dieses Konto liegt kein offener Löschantrag vor.","Aucune demande de suppression en attente pour ce compte."],
queued:["Your request is saved. Your account has not been deleted yet. You can check progress here while the account remains available.","申请已保存，账户尚未删除。账户仍可使用期间，你可以在此查看处理进度。","Tu solicitud está guardada. La cuenta todavía no se ha eliminado. Puedes consultar el progreso aquí mientras siga disponible.","Sua solicitação foi salva. A conta ainda não foi excluída. Consulte o andamento aqui enquanto a conta estiver disponível.","申請を受け付けました。アカウントはまだ削除されていません。アカウントを利用できる間は、ここで進捗を確認できます。","Dein Antrag ist gespeichert. Das Konto wurde noch nicht gelöscht. Solange es verfügbar ist, kannst du den Fortschritt hier prüfen.","Votre demande est enregistrée. Le compte n’est pas encore supprimé. Vous pouvez suivre l’avancement ici tant que le compte reste accessible."],
receipt:["Request receipt","申请回执","Comprobante de solicitud","Comprovante da solicitação","受付番号","Antragsbeleg","Reçu de la demande"],
status:["Status","状态","Estado","Status","状況","Status","État"],
requested:["Received","已受理","Recibida","Recebida","受付済み","Eingegangen","Reçue"],
processing:["Processing","处理中","En trámite","Em processamento","対応中","In Bearbeitung","En cours"],
completed:["Completed","已完成","Completada","Concluída","完了","Abgeschlossen","Terminée"],
cancelled:["Withdrawn","已撤回","Retirada","Retirada","取り下げ済み","Zurückgezogen","Retirée"],
created:["Submitted","提交日期","Enviada","Enviada","申請日時","Eingereicht","Envoyée"],
deadline:["Target completion","预计完成日期","Finalización prevista","Conclusão prevista","対応予定日","Geplanter Abschluss","Fin prévue"],
refresh:["Refresh status","刷新状态","Actualizar estado","Atualizar status","状況を更新","Status aktualisieren","Actualiser l’état"],
cancel:["Withdraw request","撤回申请","Retirar solicitud","Retirar solicitação","申請を取り下げる","Antrag zurückziehen","Retirer la demande"],
cancelConfirm:["Withdraw this deletion request? Your account will remain available.","要撤回此删除申请吗？账户将继续保留。","¿Retirar esta solicitud? La cuenta seguirá disponible.","Retirar esta solicitação? A conta continuará disponível.","削除申請を取り下げますか？アカウントは引き続き利用できます。","Diesen Löschantrag zurückziehen? Dein Konto bleibt verfügbar.","Retirer cette demande de suppression ? Le compte restera disponible."],
withdrawn:["This request was withdrawn. No deletion is scheduled through this request.","此申请已撤回，不会据此安排删除。","La solicitud fue retirada. No se eliminará la cuenta mediante esta solicitud.","A solicitação foi retirada. Nenhuma exclusão está programada por ela.","この申請は取り下げられました。この申請による削除は予定されていません。","Dieser Antrag wurde zurückgezogen. Auf seiner Grundlage ist keine Löschung geplant.","Cette demande a été retirée. Aucune suppression n’est prévue au titre de cette demande."],
error:["We could not save or read your request. No new completion is confirmed. Check your connection and try again.","暂时无法保存或读取申请，尚未确认任何新的处理结果。请检查网络后重试。","No pudimos guardar o consultar la solicitud. No se ha confirmado ningún resultado nuevo. Comprueba la conexión e inténtalo otra vez.","Não foi possível salvar ou consultar a solicitação. Nenhum novo resultado foi confirmado. Verifique a conexão e tente novamente.","申請の保存または確認ができませんでした。新たな処理結果は確認されていません。接続を確認して再試行してください。","Der Antrag konnte nicht gespeichert oder gelesen werden. Es wurde kein neues Ergebnis bestätigt. Prüfe deine Verbindung und versuche es erneut.","Impossible d’enregistrer ou de consulter la demande. Aucun nouveau résultat n’est confirmé. Vérifiez la connexion et réessayez."],
retry:["Try again","重试","Reintentar","Tentar novamente","再試行","Erneut versuchen","Réessayer"],
rate:["Too many requests. Please wait a few minutes before trying again.","操作过于频繁，请稍等几分钟后重试。","Demasiadas solicitudes. Espera unos minutos antes de volver a intentarlo.","Muitas solicitações. Aguarde alguns minutos antes de tentar novamente.","操作回数が多すぎます。数分待ってから再試行してください。","Zu viele Anfragen. Warte bitte einige Minuten und versuche es erneut.","Trop de demandes. Veuillez patienter quelques minutes avant de réessayer."],
closed:["The request has changed or processing has already begun. Refresh to see its current status.","申请状态已改变，或已经开始处理。请刷新查看最新状态。","La solicitud cambió o ya empezó a tramitarse. Actualiza para ver su estado actual.","A solicitação mudou ou já começou a ser processada. Atualize para ver o status atual.","申請状況が変更されたか、処理が始まっています。更新して現在の状況をご確認ください。","Der Antrag hat sich geändert oder wird bereits bearbeitet. Aktualisiere den Status.","La demande a changé ou son traitement a commencé. Actualisez pour voir l’état actuel."],
training:["Account-linked Skill Paths sessions, answers, hints, confidence, review dates and course progress are included in the deletion request.","删除申请包括与账户关联的技能训练记录、答案、提示使用、信心反馈、复习日期和课程进度。","La solicitud incluye sesiones, respuestas, pistas, confianza, fechas de repaso y progreso de los itinerarios vinculados a la cuenta.","A solicitação inclui sessões, respostas, dicas, confiança, datas de revisão e progresso das trilhas vinculados à conta.","アカウントに関連する学習コースのセッション、回答、ヒント、確信度、復習日、進捗も削除申請の対象です。","Der Antrag umfasst zugeordnete Lernpfad-Sitzungen, Antworten, Hinweise, Selbsteinschätzungen, Wiederholungstermine und Kursfortschritt.","La demande inclut les séances, réponses, indices, niveaux de confiance, dates de révision et progression des parcours liés au compte."],
recordRetention:["A minimal request receipt and processing history are retained for 90 days after completion or withdrawal, then deleted during routine cleanup.","申请完成或撤回后，最少必要的回执和处理记录保留 90 天，随后在例行清理中删除。","Conservamos un comprobante mínimo y el historial de trámite durante 90 días tras completarse o retirarse la solicitud; después se eliminan durante la limpieza habitual.","Mantemos um comprovante mínimo e o histórico de processamento por 90 dias após a conclusão ou retirada; depois são excluídos durante a limpeza de rotina.","完了または取り下げ後90日間、最小限の受付・処理記録を保持し、その後の通常の整理作業で削除します。","Ein minimaler Beleg und Bearbeitungsverlauf bleiben nach Abschluss oder Rücknahme 90 Tage erhalten und werden danach bei der routinemäßigen Bereinigung gelöscht.","Un reçu minimal et l’historique de traitement sont conservés 90 jours après la fin ou le retrait, puis supprimés lors du nettoyage habituel."],
adminHeading:["Deletion request queue","账户删除申请队列","Cola de solicitudes de eliminación","Fila de solicitações de exclusão","削除申請の管理","Warteschlange der Löschanträge","File des demandes de suppression"],
adminInfo:["Authorized operators only. These controls do not delete accounts, remove data or send email. Complete those steps through the approved operator process before marking a request completed.","仅限授权管理员。这里的操作不会删除账户、清理资料或发送邮件。请先按既定管理员流程完成这些步骤，再标记申请完成。","Solo para operadores autorizados. Estos controles no eliminan cuentas ni datos ni envían correos. Completa esos pasos mediante el proceso autorizado antes de marcar la solicitud como completada.","Somente operadores autorizados. Estes controles não excluem contas ou dados nem enviam e-mails. Conclua essas etapas pelo processo aprovado antes de marcar a solicitação como concluída.","権限のある担当者向けです。この操作でアカウントやデータの削除、メール送信は行われません。所定の手順を完了してから完了済みにしてください。","Nur für berechtigte Bearbeiter. Diese Funktionen löschen weder Konten noch Daten und versenden keine E-Mails. Führe die vorgesehenen Schritte aus, bevor du einen Antrag abschließt.","Réservé aux opérateurs autorisés. Ces commandes ne suppriment ni compte ni données et n’envoient pas d’e-mail. Effectuez ces étapes selon la procédure approuvée avant de clôturer une demande."],
adminEmpty:["No requests are waiting for processing.","目前没有等待处理的申请。","No hay solicitudes pendientes de trámite.","Não há solicitações aguardando processamento.","対応待ちの申請はありません。","Keine Anträge warten auf Bearbeitung.","Aucune demande en attente de traitement."],
accountId:["Account identifier","账户标识","Identificador de cuenta","Identificador da conta","アカウント識別子","Kontokennung","Identifiant du compte"],
accountRemoved:["Sign-in account removed","登录账户已移除","Cuenta de acceso eliminada","Conta de acesso removida","ログインアカウント削除済み","Anmeldekonto entfernt","Compte de connexion supprimé"],
language:["Request language","申请语言","Idioma de la solicitud","Idioma da solicitação","申請言語","Antragssprache","Langue de la demande"],
start:["Mark as processing","标记为处理中","Marcar en trámite","Marcar em processamento","対応中にする","Als in Bearbeitung markieren","Marquer en cours"],
finish:["Confirm completion","确认已完成","Confirmar finalización","Confirmar conclusão","完了を確認","Abschluss bestätigen","Confirmer la fin"],
cleanupAck:["I have removed the account and associated personal data, except records that must be retained for the stated legal or security purposes.","我已删除账户及相关个人资料，仅保留已说明的法律或安全目的所必需的记录。","He eliminado la cuenta y los datos personales asociados, salvo los registros necesarios para los fines legales o de seguridad indicados.","Removi a conta e os dados pessoais associados, exceto registros necessários para as finalidades legais ou de segurança informadas.","説明済みの法的・安全上の目的で保持が必要な記録を除き、アカウントと関連する個人データを削除しました。","Ich habe das Konto und zugehörige personenbezogene Daten entfernt, abgesehen von den für die genannten rechtlichen oder Sicherheitszwecke erforderlichen Aufzeichnungen.","J’ai supprimé le compte et ses données personnelles, sauf les éléments nécessaires aux fins légales ou de sécurité indiquées."],
notificationAck:["I have sent the account holder a completion confirmation explaining any required retention.","我已向账户持有人发送完成确认，并说明必须保留的记录。","He enviado al titular una confirmación de finalización explicando cualquier conservación obligatoria.","Enviei ao titular a confirmação de conclusão explicando qualquer retenção necessária.","アカウント所有者に完了通知を送り、保持が必要な記録について説明しました。","Ich habe den Kontoinhaber über den Abschluss informiert und erforderliche Aufbewahrungen erklärt.","J’ai envoyé au titulaire une confirmation de fin en précisant toute conservation nécessaire."],
accountExists:["The sign-in account still exists. This request cannot be marked completed.","登录账户仍然存在，不能将此申请标记为完成。","La cuenta de acceso todavía existe. No se puede marcar la solicitud como completada.","A conta de acesso ainda existe. A solicitação não pode ser marcada como concluída.","ログインアカウントがまだ存在するため、完了にできません。","Das Anmeldekonto besteht noch. Der Antrag kann nicht als abgeschlossen markiert werden.","Le compte de connexion existe encore. La demande ne peut pas être marquée comme terminée."],
previous:["Previous","上一页","Anterior","Anterior","前へ","Zurück","Précédent"],
next:["Next","下一页","Siguiente","Próxima","次へ","Weiter","Suivant"],
updated:["Status updated.","状态已更新。","Estado actualizado.","Status atualizado.","状況を更新しました。","Status aktualisiert.","État actualisé."]
};
const catalog=Object.fromEntries(languages.map((lang,index)=>[lang,Object.fromEntries(Object.entries(copy).map(([key,values])=>[key,values[index]]))]));
VQLocale.register("deletion",catalog);
const $=id=>document.getElementById(id),t=key=>VQLocale.message("deletion."+key);
const API="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/account-deletion-request";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i",SESSION="viralquiz_auth_tab_session";
let current=null,admin=false,busy=false,offset=0,generation=0,suspended=false;
function session(){if(typeof VQNativeSession!=="undefined")return VQNativeSession.read();try{return JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{return null}}
function message(key){$("deletion-message").textContent=t(key);}
function button(key,handler){const b=document.createElement("button");b.type="button";b.className="action secondary";b.textContent=t(key);b.addEventListener("click",handler);return b;}
function paragraph(text,cls=""){const p=document.createElement("p");p.textContent=text;if(cls)p.className=cls;return p;}
function date(value){const n=new Date(value);return Number.isFinite(n.getTime())?new Intl.DateTimeFormat(VQLocale.get(),{dateStyle:"medium"}).format(n):"—";}
function pair(list,key,value){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=t(key);dd.textContent=value;list.append(dt,dd);}
function validReceipt(value){return value&&/^[a-f0-9-]{36}$/i.test(value.request_id)&&["requested","processing","completed","cancelled"].includes(value.status);}
const active=serial=>!suspended&&serial===generation;
const stale=()=>Object.assign(Error("view_changed"),{obsolete:true});
function payload(result){return result.read();}
async function call(body){
 const serial=generation;if(!active(serial))throw stale();
 const signedIn=await VQPlayer.ensure();if(!active(serial))throw stale();
 if(!signedIn)throw Object.assign(Error("sign_in"),{status:401});
 const prior=session(),token=prior?.token;
 if(typeof token!=="string")throw Object.assign(Error("sign_in"),{status:401});
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),12000);
 try{
  const response=await fetch(API,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:control.signal,
   headers:{apikey:PUB,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>null);
  if(!active(serial))throw stale();
  if(session()?.token!==token)throw Object.assign(Error("session_changed"),{status:401});
  if(!response.ok||data?.ok!==true)throw Object.assign(Error("request_failed"),{status:response.status,reason:data?.error});
  return{read:()=>{if(!active(serial))throw stale();if(session()?.token!==token)throw Object.assign(Error("session_changed"),{status:401});return data;}};
 }finally{clearTimeout(timer)}
}
function clearPrivate(){
 generation++;current=null;admin=false;busy=false;offset=0;
 $("deletion-form").hidden=true;$("deletion-confirm").checked=false;$("deletion-submit").disabled=true;
 $("deletion-receipt").replaceChildren();$("deletion-admin").hidden=true;$("deletion-queue").replaceChildren();
 $("deletion-signin").hidden=true;$("deletion-refresh").disabled=suspended;message("loading");
}
function login(){
 clearPrivate();
 $("deletion-signin").hidden=false;$("deletion-signin-link").href=VQPlayer.accountLink("account-deletion.html");
}
function failed(error){
 if(error.obsolete)return;
 if(error.status===401){login();message("signInHelp");return;}
 if(error.status===403){admin=false;$("deletion-admin").hidden=true;$("deletion-queue").replaceChildren();offset=0;}
 message(error.status===429?"rate":error.reason==="account_still_exists"?"accountExists":error.status===409?"closed":"error");
}
function render(){
 const target=$("deletion-receipt");target.replaceChildren();
 const open=current&&["requested","processing"].includes(current.status);
 $("deletion-form").hidden=Boolean(open);$("deletion-confirm").checked=false;$("deletion-submit").disabled=true;
 if(!current){message("empty");return;}
 const title=document.createElement("h3"),list=document.createElement("dl");title.textContent=t("receipt");
 pair(list,"receipt",current.request_id);pair(list,"status",t(current.status));pair(list,"created",date(current.requested_at));pair(list,"deadline",date(current.target_by));target.append(title,list);
 message(current.status==="cancelled"?"withdrawn":current.status==="completed"?"completed":"queued");
 if(current.status==="requested")target.append(button("cancel",()=>{if(window.confirm(t("cancelConfirm")))void mutate({action:"cancel",request_id:current.request_id});}));
}
function setBusy(value){busy=value;$("deletion-submit").disabled=value||!$("deletion-confirm").checked;$("deletion-refresh").disabled=value;}
async function refresh(){
 if(busy||suspended)return;const serial=++generation;setBusy(true);message("loading");
 try{
  const data=payload(await call({action:"status"}));if(!active(serial))return;
  if(data.request!==null&&!validReceipt(data.request))throw Error("invalid_response");
  current=data.request;admin=data.can_manage_requests===true;$("deletion-signin").hidden=true;render();
  $("deletion-admin").hidden=!admin;if(admin)await queue();else{$("deletion-queue").replaceChildren();offset=0;}
 }catch(error){if(active(serial))failed(error)}finally{if(active(serial))setBusy(false)}
}
async function mutate(body){
 if(busy||suspended)return;const serial=generation;setBusy(true);message("working");
 try{const data=payload(await call(body));if(!validReceipt(data.request))throw Error("invalid_response");current=data.request;render();if(admin)await queue();}
 catch(error){if(active(serial))failed(error)}finally{if(active(serial))setBusy(false)}
}
function acknowledgement(key){const label=document.createElement("label"),input=document.createElement("input"),span=document.createElement("span");label.className="confirmation";input.type="checkbox";span.textContent=t(key);label.append(input,span);return{label,input};}
async function manage(body){
 if(busy||suspended)return;const serial=generation;setBusy(true);message("working");
 try{payload(await call(body));message("updated");await queue();}catch(error){if(active(serial))failed(error)}finally{if(active(serial))setBusy(false)}
}
async function queue(){
 const data=payload(await call({action:"admin_queue",limit:20,offset}));
 if(!Array.isArray(data.requests)||!data.requests.every(validReceipt)||!Number.isSafeInteger(data.total))throw Error("invalid_queue");
 const target=$("deletion-queue");target.replaceChildren();
 if(!data.requests.length)target.append(paragraph(t("adminEmpty")));
 for(const item of data.requests){
  const card=document.createElement("article"),list=document.createElement("dl");card.className="operator-request";
  pair(list,"receipt",item.request_id);pair(list,"accountId",item.user_id||t("accountRemoved"));pair(list,"status",t(item.status));pair(list,"created",date(item.requested_at));pair(list,"deadline",date(item.target_by));
  let language=item.locale;try{language=new Intl.DisplayNames([VQLocale.get()],{type:"language"}).of(item.locale)}catch{}
  pair(list,"language",language);card.append(list);
  if(item.status==="requested")card.append(button("start",()=>void manage({action:"admin_start",request_id:item.request_id})));
  if(item.status==="processing"){
   if(item.user_id)card.append(paragraph(t("accountExists"),"muted"));
   else{
    const cleanup=acknowledgement("cleanupAck"),notice=acknowledgement("notificationAck");
    const finish=button("finish",()=>void manage({action:"admin_complete",request_id:item.request_id,cleanup_confirmed:cleanup.input.checked,notification_confirmed:notice.input.checked}));
    finish.disabled=true;const change=()=>{finish.disabled=busy||!cleanup.input.checked||!notice.input.checked;};
    cleanup.input.addEventListener("change",change);notice.input.addEventListener("change",change);card.append(cleanup.label,notice.label,finish);
   }
  }
  target.append(card);
 }
 $("deletion-previous").disabled=offset===0;$("deletion-next").disabled=offset+20>=data.total;
}
function start(){
 if(!$("deletion-form"))return;
 $("deletion-confirm").addEventListener("change",()=>{$("deletion-submit").disabled=busy||!$("deletion-confirm").checked;});
 $("deletion-form").addEventListener("submit",event=>{event.preventDefault();if(!$("deletion-confirm").checked||busy)return;void mutate({action:"submit",confirmed:true,confirmation_version:"2026-12-11",locale:VQLocale.get()});});
 $("deletion-refresh").addEventListener("click",()=>void refresh());
 $("deletion-previous").addEventListener("click",()=>{if(!busy&&offset>0){offset=Math.max(0,offset-20);void refresh();}});
 $("deletion-next").addEventListener("click",()=>{if(!busy){offset+=20;void refresh();}});
 window.addEventListener("pagehide",()=>{suspended=true;clearPrivate();});
 window.addEventListener("pageshow",event=>{if(event.persisted){suspended=false;clearPrivate();void refresh();}});
 void refresh();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
