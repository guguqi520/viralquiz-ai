/* Android footer. No website donations, checkout links or ad network. */
function moneyFooter(){
 const foot=document.getElementById('foot');if(!foot||foot.querySelector('.money-links'))return;
 const nav=document.createElement('nav');nav.className='money-links';
 for(const [key,path] of [['checkAccount','member-login.html'],['privacy','privacy.html'],['support','contact.html'],['deleteAccount','account-deletion.html']]){
  const a=document.createElement('a');a.href=path;a.textContent=VQLocale.message('native.'+key);nav.append(a);
 }
 foot.append(nav);
}
function moneyMount(){moneyFooter();}
function moneyBoot(){moneyFooter();}
