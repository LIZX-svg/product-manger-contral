import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { WukanDirection, WukanPrice } from '@shared/wukan/types';
import { display, Field, inputClass, panelClass, rowClass, Select } from './wukan-ui';
import type { Action } from './WukanRecords';

const priceTypes: WukanPrice['price_type'][] = ['target','retail','promotion','wholesale','other'];

type PriceDraft = {id:number; price:WukanPrice; range:boolean};

function draft(id:number,price:WukanPrice):PriceDraft {
  return {id,price,range:price.amount==null && (price.amount_min!=null || price.amount_max!=null)};
}

function NumberField({name,value,onChange,integer=false}:{name:string;value?:number|null;onChange:(value:number|undefined)=>void;integer?:boolean}) {
  return <Field name={name}><input type="number" min={integer?1:0} step={integer?1:'any'} className={inputClass}
    value={value ?? ''} onChange={event=>onChange(event.target.value===''?undefined:event.target.valueAsNumber)}/></Field>;
}

export function DirectionPriceEditor({direction,run,cancel}:{direction:WukanDirection;run:Action;cancel:()=>void}) {
  const [entries,setEntries]=useState(()=>direction.price_options?.length
    ? direction.price_options.map((price,index)=>draft(index,price))
    : [draft(0,{currency:'CNY',price_type:'target'})]);
  const nextId=useRef(entries.length);
  const [saving,setSaving]=useState(false);
  function update(entry:PriceDraft,price:Partial<WukanPrice>,range=entry.range) {
    setEntries(items=>items.map(item=>item.id===entry.id?{...item,price:{...item.price,...price},range}:item));
  }
  return <form aria-label="编辑规格与百克价" className={panelClass} onSubmit={async event=>{
    event.preventDefault();
    if(saving) return;
    setSaving(true);
    try {
      const value=entries.filter(({id,price})=>id<(direction.price_options?.length ?? 0) ||
        price.sku_or_spec?.trim() || [price.amount,price.amount_min,price.amount_max,price.net_weight].some(n=>n!=null))
        .map(({price})=>({...price,currency:price.currency.trim().toUpperCase(),sku_or_spec:price.sku_or_spec?.trim() || undefined}));
      if(await run({type:'direction-prices',directionId:direction.direction_id,value})) cancel();
    } finally {setSaving(false);}
  }}>
    <h4 className="font-medium">编辑规格与百克价</h4>
    <fieldset disabled={saving} className="space-y-3">
      {entries.map((entry,index)=>{
        const {price,range}=entry;
        return <fieldset key={entry.id} className="space-y-3 rounded-md border p-3">
          {entries.length>1&&<legend className="px-1 text-sm font-medium">规格 {index+1}</legend>}
          <div className="grid gap-3 md:grid-cols-3">
            <Field name="规格名称"><input className={inputClass} value={price.sku_or_spec ?? ''}
              onChange={event=>update(entry,{sku_or_spec:event.target.value})}/></Field>
            <Field name="币种"><input className={inputClass} required pattern="[A-Za-z]{3}" maxLength={3}
              value={price.currency} onChange={event=>update(entry,{currency:event.target.value})}/></Field>
            <Field name="价格类型"><Select value={price.price_type} placeholder="" options={priceTypes.map(type=>[type,display(type)])}
              onChange={value=>update(entry,{price_type:value as WukanPrice['price_type']})}/></Field>
            <Field name="价格形式"><Select value={range?'range':'single'} placeholder="" options={ [['single','单价'],['range','价格区间']] }
              onChange={value=>{
                const isRange=value==='range';
                update(entry,isRange?{amount:undefined,amount_min:price.amount,amount_max:undefined}
                  :{amount:price.amount_min ?? price.amount_max,amount_min:undefined,amount_max:undefined},isRange);
              }}/></Field>
            {range?<>
              <NumberField name="最低价格" value={price.amount_min} onChange={amount_min=>update(entry,{amount_min})}/>
              <NumberField name="最高价格" value={price.amount_max} onChange={amount_max=>update(entry,{amount_max})}/>
            </>:<NumberField name="价格" value={price.amount} onChange={amount=>update(entry,{amount})}/>}
            <NumberField name="净重" value={price.net_weight} onChange={net_weight=>update(entry,{
              net_weight,net_weight_unit:price.net_weight_unit ?? 'g',weight_basis:price.weight_basis ?? 'whole_pack',
            })}/>
            <Field name="净重单位"><Select value={price.net_weight_unit ?? 'g'} placeholder="" options={ [['g','克'],['kg','千克']] }
              onChange={value=>update(entry,{net_weight_unit:value as WukanPrice['net_weight_unit']})}/></Field>
            <Field name="净重口径"><Select value={price.weight_basis ?? 'whole_pack'} placeholder="" options={ [['whole_pack','整包'],['one_unit','单件']] }
              onChange={value=>update(entry,{weight_basis:value as WukanPrice['weight_basis']})}/></Field>
            {price.weight_basis==='one_unit'&&<NumberField name="每包装件数" value={price.units_per_pack} integer
              onChange={units_per_pack=>update(entry,{units_per_pack})}/>}
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={()=>setEntries(items=>items.filter(item=>item.id!==entry.id))}>移除此规格</Button>
        </fieldset>;
      })}
      <div className={rowClass}>
        <Button type="submit" size="sm">保存</Button>
        <Button type="button" variant="outline" size="sm" onClick={cancel}>取消</Button>
        <Button type="button" variant="outline" size="sm" onClick={()=>{
          const entry=draft(nextId.current++,{currency:'CNY',price_type:'target'});
          setEntries(items=>[...items,entry]);
        }}>添加规格</Button>
      </div>
    </fieldset>
  </form>;
}
