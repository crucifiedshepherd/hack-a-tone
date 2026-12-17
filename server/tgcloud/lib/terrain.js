// Fixed world coordinates, half-open intervals. Test the whole footprint.
export const riverX=10, roadY=29, stripWidth=2
// Leave a clear bank and roadside on both sides, including expanded land.
export const bank=1, verge=2
export const westEnd=riverX-bank, eastStart=riverX+stripWidth+bank
export const northEnd=roadY-verge, southStart=roadY+stripWidth+verge
export function obstruction(x,y,width=1,height=1){
  const river=x<riverX+stripWidth && x+width>riverX
  const road=y<roadY+stripWidth && y+height>roadY
  if(river && road)return 'BRIDGE'
  if(river)return 'RIVER'
  if(road)return 'ROAD'
  if(y<southStart && y+height>northEnd)return 'ROADSIDE'
  if(x<eastStart && x+width>westEnd)return 'BANK'
}

export const starter=[['tree',17,17],['tree',22,21],['flowers',20,22]]

export function nearSite(site,x,y){
  return x>=site.x-1 && x<site.x+site.width+1 &&
    y>=site.y-1 && y<site.y+site.height+1
}

// Only free scenery still in its original spot may be cleared.
export function clearsDecor(site,b){
  const origin=starter[b.id-10]
  return site.id!==b.id && origin?.[0]===b.kind && origin[1]===b.x && origin[2]===b.y &&
    nearSite(site,b.x,b.y)
}

// The starter square touches the east bank and the north edge of the road.
export const landSizes=[50,62,74,86,100]
export function bounds(size){
  const inset=(size-landSizes[0])/2
  const left=riverX+stripWidth-inset, bottom=roadY+inset
  return {left,top:bottom-size,right:left+size,bottom}
}
