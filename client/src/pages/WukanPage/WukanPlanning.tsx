import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { definitionRows,pricePer100g } from '@shared/wukan/analysis';
import type { WukanDirection,WukanPackage } from '@shared/wukan/types';
import { display,Field,inputClass,panelClass,rowClass } from './wukan-ui';
import type { Action } from './WukanRecords';
import { DirectionPriceEditor } from './WukanPriceEditor';

type Props={data:WukanPackage;run:Action;locked:boolean};
type DesignRow=ReturnType<typeof definitionRows>[number];
const positionFields=[['purpose','战略目的'],['position_people','人群定位'],['position_market','市场定位'],['position_track','赛道定位']] as const;

type MatrixField='name'|'one_liner'|typeof positionFields[number][0];

export function DirectionMatrix({data,locked,run,openAsset}:Props&{openAsset:(id:string)=>void}) {
  const [selected,setSelected]=useState(data.directions.slice(0,4).map(d=>d.direction_id));
  const [selectedDirection,setSelectedDirection]=useState(data.directions[0]?.direction_id ?? '');
  const [editing,setEditing]=useState<DesignRow|null>(null),[value,setValue]=useState('');
  const [matrixEdit,setMatrixEdit]=useState<{directionId:string;field:MatrixField;title:string;value:string}|null>(null);
  const [priceDirection,setPriceDirection]=useState<string|null>(null);
  const rows=data.directions.filter(d=>selected.includes(d.direction_id)).slice(0,4);
  const active=rows.find(d=>d.direction_id===selectedDirection) ?? rows[0] ?? data.directions[0];
  const priceTarget=data.directions.find(d=>d.direction_id===priceDirection);
  const begin=(row:DesignRow)=>{setEditing(row);setValue(row.value);};
  function editField(direction:WukanDirection,field:MatrixField,title:string,currentValue:string) {
    if(locked) return null;
    return <Button size="sm" variant="ghost" aria-label={'编辑'+title} onClick={()=>{
      setPriceDirection(null);
      setMatrixEdit({directionId:direction.direction_id,field,title,value:currentValue});
    }}>编辑</Button>;
  }
  return <div className="space-y-4">
    <section className={panelClass}><h3 className="font-semibold">概念方向矩阵</h3>
      {matrixEdit&&!locked&&<form aria-label="编辑方向字段" className={panelClass} onSubmit={event=>{
        event.preventDefault();
        const {directionId,field,value}=matrixEdit;
        void run({type:'direction-value',directionId,field,value}).then(ok=>{if(ok)setMatrixEdit(null);});
      }}>
        <Field name={matrixEdit.title}><textarea autoFocus rows={2} className={inputClass} value={matrixEdit.value}
          required={matrixEdit.field==='name'||matrixEdit.field==='one_liner'}
          onChange={event=>setMatrixEdit({...matrixEdit,value:event.target.value})}/></Field>
        <div className={rowClass}><Button size="sm" type="submit">保存</Button><Button variant="outline" size="sm" type="button" onClick={()=>setMatrixEdit(null)}>取消</Button></div>
      </form>}
      {priceTarget&&!locked&&<DirectionPriceEditor key={priceTarget.direction_id} direction={priceTarget} run={run} cancel={()=>setPriceDirection(null)}/>}
      {data.directions.length>1&&<p className="text-sm text-muted-foreground">每次最多并列 4 个方向。点击方向名称查看单品定义。</p>}
      {data.directions.length>1&&<div className={rowClass}>{data.directions.map(d=><label key={d.direction_id} className="flex gap-2 text-sm">
        <input type="checkbox" checked={selected.includes(d.direction_id)} disabled={!selected.includes(d.direction_id)&&selected.length>=4}
          onChange={e=>{
            setSelected(e.target.checked?[...selected,d.direction_id]:selected.filter(id=>id!==d.direction_id));
            setEditing(null);
          }}/>{d.name}</label>)}</div>}
      {rows.length>0&&<div className="overflow-auto"><table className="w-full table-fixed border-collapse text-left text-sm"><thead><tr className="border-b">
        <th className="w-32 p-2">字段</th>{rows.map(d=><th key={d.direction_id} className="min-w-32 p-2">
          {data.directions.length>1?<button type="button" className="underline underline-offset-4" aria-label={'查看'+d.name+'的单品定义'}
            aria-controls="wukan-single-product" aria-pressed={active?.direction_id===d.direction_id}
            onClick={()=>{setSelectedDirection(d.direction_id);setEditing(null);}}>{d.name}</button>:d.name}
          {editField(d,'name','名称',d.name)}</th>)}</tr></thead>
        <tbody><tr className="border-b"><th className="p-2">说明</th>{rows.map(d=><td key={d.direction_id} className="align-top p-2">
          {d.one_liner}{editField(d,'one_liner','说明',d.one_liner)}</td>)}</tr>
          {positionFields.map(([key,title])=><tr key={key} className="border-b"><th className="p-2">{title}</th>{rows.map(d=>{
            const inherited=typeof data.project.shared_design?.[key]==='string'?String(data.project.shared_design[key]):'';
            const value=d[key]||inherited;
            return <td key={d.direction_id} className="p-2 align-top">
              {value||'待补'}{!d[key]&&inherited&&<small className="ml-1 text-muted-foreground">共享</small>}{editField(d,key,title,value)}
            </td>;
          })}</tr>)}
          <tr className="border-b"><th className="p-2">规格与百克价</th>{rows.map(d=>{
            const specs=d.definition_items?.filter(item=>['p.pack.spec','profit.retail_price'].includes(item.row_id))
              .map(item=>item.value).filter(Boolean).join(' · ');
            return <td key={d.direction_id} className="p-2 align-top">
              {!d.price_options?.length&&(specs ? specs+' · 百克价待补' : '待补')}
              {d.price_options?.map((p,i)=>{
                const per100=pricePer100g(p);
                const normalized=per100.value?.toFixed(4) ?? (per100.min!=null||per100.max!=null
                  ? (per100.min?.toFixed(2) ?? '未披露')+'–'+(per100.max?.toFixed(2) ?? '未披露') : null);
                const original=[p.amount ?? p.amount_min,p.amount_max].filter(value=>value!=null).join('–');
                return <p key={i}>
                  {p.sku_or_spec || '规格 '+(i+1)} · {display(p.price_type)}{original&&' '+p.currency+' '+original}
                  {' · '}{normalized ? p.currency+' '+normalized+' / 100g' : '百克价待补'}
                  {per100.outsideTarget&&<strong className="ml-1 text-destructive">超目标区间</strong>}
                </p>;
              })}
              {!locked&&<Button size="sm" variant="ghost" aria-label="编辑规格与百克价"
                onClick={()=>{setMatrixEdit(null);setPriceDirection(d.direction_id);}}>编辑</Button>}
            </td>;
          })}</tr>
        </tbody></table></div>}
    </section>
    {active&&<section id="wukan-single-product" className={panelClass} aria-labelledby="wukan-definition-heading">
      <h3 id="wukan-definition-heading" className="font-semibold">27 行单品定义{data.directions.length>1&&' · '+active.name}</h3>
      <div className="rounded-md bg-muted/40 p-3 text-sm space-y-1">
        <p>消费者与场景　{[active.audience,active.scenario_task,active.need_claim].filter(Boolean).join(' · ') || '待补'}</p>
        <p>购买假设与验证　{[active.purchase_hypothesis,active.validation_plan].filter(Boolean).join(' · ') || '待补'}</p>
        <p>风险与研发目标　{[active.risks,active.health_target&&JSON.stringify(active.health_target)].filter(Boolean).join(' · ') || '待补'}</p>
        <p>拟议表达及合规　{active.regulatory_review?JSON.stringify(active.regulatory_review):'待复核'}</p>
      </div>
      {editing&&!locked&&<form aria-label="编辑单品定义" className={panelClass} onSubmit={e=>{e.preventDefault();void run({type:'design-value',directionId:active.direction_id,rowId:editing.id,value}).then(ok=>{if(ok)setEditing(null);});}}>
        <h4 className="font-medium">{editing.element} {editing.sub}</h4>
        <Field name="具体要求"><textarea autoFocus className={inputClass} rows={3} value={value} onChange={e=>setValue(e.target.value)}/></Field>
        <div className={rowClass}><Button size="sm" type="submit">保存</Button><Button variant="outline" size="sm" type="button" onClick={()=>setEditing(null)}>取消</Button></div>
      </form>}
      <div className="overflow-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b">
        {['维度','具体元素','具体要求','操作'].map(k=><th key={k} className="p-2">{k}</th>)}</tr></thead><tbody>
        {definitionRows(active,data).map(row=><tr key={row.id} className="border-b align-top">
          <td className="p-2">{row.dimension}</td><td className="p-2">{row.element} {row.sub}</td>
          <td className="p-2">{row.value || '待补'}{row.inherited?' · 共享':''}</td>
          <td className="p-2"><div className={rowClass}>
            {!locked&&<Button variant="ghost" size="sm" onClick={()=>begin(row)}>编辑</Button>}
            {row.item?.asset_refs?.map(a=><Button key={a} size="sm" variant="ghost" onClick={()=>openAsset(a)}>图片</Button>)}
          </div></td></tr>)}
      </tbody></table></div>
    </section>}
  </div>;
}
