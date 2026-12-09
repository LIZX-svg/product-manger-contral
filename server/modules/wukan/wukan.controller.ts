import { BadRequestException,Body,Controller,Get,Param,Post,Query,Req,Res,StreamableFile,UploadedFile,UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request,Response } from 'express';
import type { RequestUser } from '../../auth/jwt.strategy';
import { DOCX_CONTENT_TYPE } from '../concepts/concept-word';
import { WukanService } from './wukan.service';
import { WukanGenerationDto } from './wukan-generation.dto';
import { wukanWord } from './wukan-word';

type UserRequest = Request & {user:RequestUser};
const disposition=(mode:string,name:string)=>mode+"; filename*=UTF-8''"+encodeURIComponent(Array.from(name).filter(c=>!/[\ud800-\udfff]/u.test(c)).join('')).replace(/['()*]/g,x=>'%'+x.charCodeAt(0).toString(16));
@Controller('api/research-projects')
export class WukanController {
  constructor(private readonly service:WukanService) {}

  @Get()
  list(@Query() query:Parameters<WukanService['list']>[0]) { return this.service.list(query); }
  @Post()
  create(@Body() input:Parameters<WukanService['create']>[0],@Req() req:UserRequest) { return this.service.create(input,req.user.id); }
  @Post('generate')
  generate(@Body() input:WukanGenerationDto,@Req() req:UserRequest) { return this.service.generate(input,req.user.id); }
  @Post('import-preview')
  preview(@Body('packet') packet:unknown) { return this.service.preview(packet); }
  @Post('import')
  import(@Body('packet') packet:unknown,@Body('allowNewRevision') yes:unknown,@Req() req:UserRequest) { return this.service.import(packet,req.user.id,yes===true); }
  @Get(':id')
  get(@Param('id') id:string,@Query('revision') revision?:string) { return this.service.get(id,revision); }
  @Post(':id/actions')
  command(@Param('id') id:string,@Body('change') change:number,@Body('command') command:Parameters<WukanService['command']>[2],@Req() req:UserRequest) {
    return this.service.command(id,change,command,req.user.id);
  }
  @Get(':id/export')
  export(@Param('id') id:string,@Query('revision') revision?:string) { return this.service.export(id,revision); }
  @Get(':id/word')
  async word(@Param('id') id:string,@Res({passthrough:true}) res:Response,@Query('revision') revision?:string) {
    const {data}=await this.service.get(id,revision);
    res.setHeader('Cache-Control','private, no-store');
    return new StreamableFile(await wukanWord(data),{type:DOCX_CONTENT_TYPE,disposition:disposition('attachment',data.project.title+'.docx')});
  }
  @Post(':id/assets')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:30*1024*1024,files:1}}))
  asset(@Param('id') id:string,@Body() body:{change:string;revision:string;role?:string;assetId?:string;section?:string},
    @UploadedFile() file:Parameters<WukanService['upload']>[3],@Req() req:UserRequest) {
    if(!file || !/^[1-9]\d*$/.test(body.change)) throw new BadRequestException('请选择附件，并重新加载当前版本');
    return this.service.upload(id,Number(body.change),body.revision,file,body.role || 'source_image',body.assetId,req.user.id,body.section);
  }
  @Get(':id/versions/:revision/assets/:asset')
  async raw(@Param('id') id:string,@Param('revision') revision:string,@Param('asset') assetId:string,@Res({passthrough:true}) res:Response) {
    const {asset,buffer}=await this.service.readAsset(id,revision,assetId);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    return new StreamableFile(buffer,{type:asset.mime_type || 'application/octet-stream',disposition:disposition('inline',asset.file_name)});
  }
}
