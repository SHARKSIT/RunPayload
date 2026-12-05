const $=s=>document.querySelector(s);
const files=[];
let githubConnected=false;
const repo="SHARKSIT/RunPayload-Build";
const token=()=>$("#token").value.trim();
const setStatus=(s,p)=>{$("#status").textContent=s;$("#progress").style.width=p+"%";};
function render(){
  $("#items").innerHTML="";
  files.forEach((f,i)=>{
    const li=document.createElement("li");
    const name=document.createElement("span");name.className="name";name.textContent=f.name+" · "+(f.size/1024/1024).toFixed(2)+" MB";
    const up=document.createElement("button");up.textContent="↑";up.disabled=i===0;up.onclick=()=>{[files[i-1],files[i]]=[files[i],files[i-1]];render();};
    const down=document.createElement("button");down.textContent="↓";down.disabled=i===files.length-1;down.onclick=()=>{[files[i+1],files[i]]=[files[i],files[i+1]];render();};
    const del=document.createElement("button");del.textContent="×";del.className="remove";del.onclick=()=>{files.splice(i,1);render();};
    li.append(name,up,down,del);$("#items").append(li);
  });
  $("#build").disabled=!files.length||!githubConnected;
}
function add(list){for(const f of list){if(!f.name.toLowerCase().endsWith(".elf"))continue;if(!files.some(x=>x.name===f.name&&x.size===f.size))files.push(f);}render();}
$("#files").addEventListener("change",e=>{add(e.target.files);e.target.value="";});
$("#drop").addEventListener("dragover",e=>e.preventDefault());
$("#drop").addEventListener("drop",e=>{e.preventDefault();add(e.dataTransfer.files);});
$("#token").addEventListener("input",()=>{
  githubConnected=false;
  $("#connection").textContent=token()?"Token da verificare":"Non connesso";
  $("#connection").className="muted";
  render();
});
$("#connect").addEventListener("click",async()=>{
  const value=token();
  if(!value){$("#connection").textContent="Inserisci prima il token";githubConnected=false;render();return;}
  const button=$("#connect");button.disabled=true;
  $("#connection").textContent="Verifica connessione…";
  $("#connection").className="muted";githubConnected=false;render();
  try{
    const response=await fetch("https://api.github.com/repos/"+repo,{headers:{Authorization:"Bearer "+value,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.message||("GitHub API "+response.status));
    if(!data.private)throw new Error("Il repository RunPayload-Build non risulta privato.");
    githubConnected=true;
    $("#connection").textContent="Connesso a GitHub ✓";
    $("#connection").className="muted connected";
  }catch(error){
    $("#connection").textContent="Connessione non riuscita: "+error.message;
    $("#connection").className="muted";
  }finally{button.disabled=false;render();}
});
async function api(path,method="GET",body){
  const r=await fetch("https://api.github.com"+path,{method,headers:{Authorization:"Bearer "+token(),"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.message||("GitHub API "+r.status));
  return data;
}
function showActionsLink(){
  const a=$("#runlink");a.href="https://github.com/"+repo+"/actions";a.textContent="Apri GitHub Actions ↗";a.removeAttribute("download");a.classList.remove("hidden");
}
async function monitorBuild(job,branch){
  const started=Date.now();
  let run=null;
  while(Date.now()-started<20*60*1000){
    const data=await api("/repos/"+repo+"/actions/runs?branch="+encodeURIComponent(branch)+"&event=workflow_dispatch&per_page=10");
    run=(data.workflow_runs||[]).find(x=>x.head_branch===branch);
    if(run){
      const runUrl=run.html_url||("https://github.com/"+repo+"/actions");
      const a=$("#runlink");a.href=runUrl;a.textContent="Apri i dettagli della compilazione ↗";a.removeAttribute("download");a.classList.remove("hidden");
      if(run.status!=="completed"){
        setStatus(run.status==="queued"?"Build in coda su GitHub Actions…":"Compilazione in corso su GitHub Actions…",85);
      }else if(run.conclusion==="success"){
        setStatus("Build completata! Recupero RunPayload.elf…",95);
        const artifacts=await api("/repos/"+repo+"/actions/runs/"+run.id+"/artifacts");
        const artifact=(artifacts.artifacts||[]).find(x=>x.name==="RunPayload-"+job&&!x.expired);
        if(!artifact)throw new Error("Build riuscita, ma l'artefatto non è disponibile o è scaduto.");
        const response=await fetch("https://api.github.com/repos/"+repo+"/actions/artifacts/"+artifact.id+"/zip",{headers:{Authorization:"Bearer "+token(),"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});
        if(!response.ok)throw new Error("Impossibile scaricare l'artefatto (HTTP "+response.status+"). Apri GitHub Actions per scaricarlo manualmente.");
        const blob=await response.blob();
        const url=URL.createObjectURL(blob);
        a.href=url;a.download="RunPayload-"+job+".zip";a.textContent="Scarica RunPayload.elf (ZIP) ↓";a.removeAttribute("target");a.classList.remove("hidden");
        setStatus("Completato! Scarica lo ZIP: contiene RunPayload.elf.",100);
        return;
      }else{
        setStatus("Build "+(run.conclusion||"terminata")+". Apri GitHub Actions per vedere l'errore.",0);
        throw new Error("La compilazione è terminata con esito: "+(run.conclusion||"sconosciuto")+".");
      }
    }else{
      setStatus("In attesa che GitHub avvii la compilazione…",82);
    }
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
  showActionsLink();
  throw new Error("Tempo massimo di attesa superato. La build potrebbe essere ancora in corso: controlla GitHub Actions.");
}
$("#build").onclick=async()=>{
  if(!files.length||!githubConnected)return;
  $("#build").disabled=true;$("#runlink").classList.add("hidden");
  const job=crypto.randomUUID();
  const branch="runpayload/"+job;
  let branchCreated=false;
  let workflowDispatched=false;
  try{
    const repository=await api("/repos/"+repo);
    if(!repository.private)throw new Error("Il repository di compilazione deve essere privato.");
    if(repository.default_branch!=="main")throw new Error("Il repository privato deve usare il branch main.");
    const base=await api("/repos/"+repo+"/git/ref/heads/main");
    await api("/repos/"+repo+"/git/refs","POST",{ref:"refs/heads/"+branch,sha:base.object.sha});
    branchCreated=true;
    setStatus("Validazione e caricamento dei payload…",5);
    for(let i=0;i<files.length;i++){
      const f=files[i];
      if(f.size<64)throw new Error(f.name+": file troppo piccolo per essere un ELF");
      const head=new Uint8Array(await f.slice(0,20).arrayBuffer());
      if(head[0]!==0x7f||head[1]!==69||head[2]!==76||head[3]!==70||head[4]!==2||head[5]!==1||head[18]!==62||head[19]!==0)throw new Error(f.name+": richiesto ELF64 little-endian x86-64");
      const bytes=new Uint8Array(await f.arrayBuffer());
      let binary="";const step=0x8000;for(let j=0;j<bytes.length;j+=step)binary+=String.fromCharCode(...bytes.subarray(j,j+step));
      const content=btoa(binary);
      await api("/repos/"+repo+"/contents/incoming/"+job+"/"+String(i+1).padStart(3,"0")+"-"+f.name,"PUT",{message:"Upload RunPayload build "+job,content,branch});
      setStatus("Caricamento "+(i+1)+"/"+files.length+"…",5+Math.round(65*(i+1)/files.length));
    }
    await api("/repos/"+repo+"/actions/workflows/build.yml/dispatches","POST",{ref:branch,inputs:{job_id:job}});
    workflowDispatched=true;
    setStatus("Workflow inviato. Attendo la compilazione…",80);
    await monitorBuild(job,branch);
  }catch(e){
    if(branchCreated&&!workflowDispatched){
      try{await api("/repos/"+repo+"/git/refs/heads/"+branch,"DELETE");}catch(cleanupError){console.error("Cleanup branch failed",cleanupError);}
    }
    if(!$("#status").textContent.startsWith("Build "))setStatus("Errore: "+e.message,0);
    else $("#status").textContent+=" "+e.message;
  }finally{render();}
};
render();
