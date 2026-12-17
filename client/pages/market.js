function renderMarket(s){
  const f=s.farm, version=f.version
  const used=Object.values(f.inventory).reduce((a,b)=>a+b,0)
   line('Склад · '+used+' из '+f.capacity)
   panel.lastChild.className='banner market'
   graphics.icon(panel.lastChild,'extras','storage-box')
   for(const [product,quantity] of Object.entries(f.inventory)){
    const price=s.market.prices[product]
    const productCard=block(products[product])
    productCard.className='product'
    graphics.icon(productCard,'items',product)
    note(productCard,quantity+' шт. в наличии · '+price+' за шт.')
    if(quantity){
     const count=document.createElement('input')
     count.setAttribute('aria-label','Количество · '+products[product]);count.type='range';count.min=1;count.max=quantity;count.value=1
     const controls=document.createElement('div')
     controls.className='quantity'
     const all=document.createElement('button')
     all.textContent='Выбрать всё'
     all.onclick=()=>{count.value=quantity;count.oninput()}
     controls.append(count,all)
     productCard.append(controls)
     line('',()=>{
      const units=Number(count.value)
      const sell=()=>show('market/sell',{version,product,quantity:units,period:s.market.period},1)
      if(units>=50 || (units===quantity && units>1)){
       promptPlayer('Подтвердить продажу?',[
        products[product]+' · '+units+' шт. × '+price,
        'Остаток товара после продажи · '+(quantity-units)+' шт.'
       ],'Продать за '+(units*price).toLocaleString('ru-RU')+' '+coinWord(units*price),sell)
      }else sell()
     })
     const button=panel.lastChild
     productCard.append(button)
     count.oninput=()=>{
      all.disabled=Number(count.value)===quantity
      button.textContent='Продать '+count.value+' шт. за '+count.value*price
      graphics.icon(button,'items','coins')
      if(button.querySelector('img'))button.append(button.querySelector('img'))
     }
     count.oninput()
    }
   }
}
