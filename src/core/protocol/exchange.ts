import Ajv from 'ajv/dist/2020'
import formats from 'ajv-formats'
import schema from './schemas/exchange.json' with {type:'json'}

export type Context = {
  fontes: {pmid:string;doi:string;titulo:string;ano:number;tipo:string;verificado_em:string}[]
  evidencias:{afirmacao:string;pmids:string[];limitacoes:string;confianca:string}[]
  decisoes:{motivo:string;acao:string;pmids:string[];confianca:string;observar:string}[]
  critica:string;alertas:string[];incertezas:string[]
}
let ajv:Ajv|undefined
export function validateExchange(key:keyof typeof schema.$defs, value:unknown) {
  if (!ajv) {
    ajv = new Ajv({strict:false})
    formats(ajv)
    ajv.addSchema(schema)
  }
  const validate = ajv.getSchema(schema.$id+'#/$defs/'+key)
  if (!validate || !validate(value)) {
    const issue=validate?.errors?.[0]
    throw Error('Arquivo incompatível em '+(issue?.instancePath || key)+' '+(issue?.message||''))
  }
}

export function checkContext(c:Context) {
  validateExchange('contexto',c)
  const ids=new Set(c.fontes.map(s=>s.pmid))
  if(ids.size!==c.fontes.length || c.fontes.some(s=>['33337690','35233712','28698222'].includes(s.pmid)))
    throw Error('Fonte duplicada, retratada ou com correção pendente de análise.')
  const cited=new Set(c.evidencias.flatMap(e=>e.pmids))
  if([...cited].some(id=>!ids.has(id)) || c.decisoes.some(d=>d.pmids.some(id=>!cited.has(id))))
    throw Error('Referência científica sem vínculo com o dossiê.')
}
