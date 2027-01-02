const g=require('./_news.js');module.exports=async(q,r)=>{try{r.status(200).json(await g())}catch(e){r.status(500).send(String(e.stack))}};
