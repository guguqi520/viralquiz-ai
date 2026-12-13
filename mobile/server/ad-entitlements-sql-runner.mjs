// Match psql's statement boundaries without rewriting the SQL under test.
// One large exec() fixes statement_timestamp() for the whole batch, which can
// invalidate short expiry fixtures while the WASM runtime compiles earlier DDL.
export function sqlStatements(source) {
 const statements=[];
 let start=0,mode='plain',tag='',depth=0,escape=false;
 for(let i=0;i<source.length;i++){
  const c=source[i],next=source[i+1];
  if(mode==='line'){if(c==='\n')mode='plain';continue;}
  if(mode==='block'){
   if(c==='/'&&next==='*'){depth++;i++;}
   else if(c==='*'&&next==='/'){if(--depth===0)mode='plain';i++;}
   continue;
  }
  if(mode==='dollar'){
   if(source.startsWith(tag,i)){i+=tag.length-1;mode='plain';}
   continue;
  }
  if(mode==='single'||mode==='double'){
   const quote=mode==='single'?"'":'"';
   if(mode==='single'&&escape&&c==='\\'){i++;continue;}
   if(c===quote){if(next===quote)i++;else mode='plain';}
   continue;
  }
  if(c==='-'&&next==='-'){mode='line';i++;}
  else if(c==='/'&&next==='*'){mode='block';depth=1;i++;}
  else if(c==="'"){
   escape=/[eE]/.test(source[i-1]??'')&&!/[A-Za-z0-9_$]/.test(source[i-2]??'');
   mode='single';
  }
  else if(c==='"')mode='double';
  else if(c==='$'){
   const match=source.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
   if(match){tag=match[0];mode='dollar';i+=tag.length-1;}
  }
  else if(c===';'){
   const statement=source.slice(start,i+1).trim();
   if(statement)statements.push(statement);
   start=i+1;
  }
 }
 if(!['plain','line'].includes(mode))throw new Error('Unterminated SQL '+mode+' quotation or comment');
 const tail=source.slice(start).trim();
 if(tail)statements.push(tail);
 return statements;
}

export async function runSqlScript(db,source,label='SQL fixture'){
 const statements=sqlStatements(source);
 for(let i=0;i<statements.length;i++){
  try{await db.exec(statements[i]);}
  catch(error){
   // Preserve useful diagnostics without printing the full expanded fixture.
   throw new Error(`${label}, statement ${i+1}: ${error.message}`,{
    cause:{code:error.code,where:error.where,detail:error.detail},
   });
  }
 }
}
