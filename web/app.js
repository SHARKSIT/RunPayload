const $=s=>document.querySelector(s);
const files=[];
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
  $("#build").disabled=!files.length||!token();
}
function add(list){for(const f of list){if(!f.name.toLowerCase().endsWith(".elf"))continue;if(!files.some(x=>x.name===f.name&&x.size===f.size))files.push(f);}render();}
$("#files").addEventListener("change",e=>{add(e.target.files);e.target.value="";});
$("#drop").addEventListener("dragover",e=>e.preventDefault());
$("#drop").addEventListener("drop",e=>{e.preventDefault();add(e.dataTransfer.files);});
$("#token").addEventListener("input",render);
async function api(path,method="GET",body){
  const r=await fetch("https://api.github.com"+path,{method,headers:{Authorization:"Bearer "+token(),"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.message||("GitHub API "+r.status));
  return data;
}
$("#build").onclick=async()=>{
  if(!files.length||!token())return;
  $("#build").disabled=true;$("#runlink").classList.add("hidden");
  const job=crypto.randomUUID();
  const branch="runpayload/"+job;
  let branchCreated=false;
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
    setStatus("Build avviata! GitHub Actions sta preparando il launcher.",75);
    const link="https://github.com/"+repo+"/actions";
    $("#runlink").href=link;$("#runlink").textContent="Apri GitHub Actions per seguire la build e scaricare l'artefatto ↗";$("#runlink").classList.remove("hidden");
    setStatus("Workflow inviato correttamente. Il branch temporaneo verrà eliminato al termine.",80);
  }catch(e){
    if(branchCreated){try{await api("/repos/"+repo+"/git/refs/heads/"+branch,"DELETE");}catch(cleanupError){console.error("Cleanup branch failed",cleanupError);}}
    setStatus("Errore: "+e.message,0);
  }finally{render();}
};
render();
