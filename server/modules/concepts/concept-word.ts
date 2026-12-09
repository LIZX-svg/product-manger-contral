import { escapeXml } from './concept-word-xml';
import JSZip from 'jszip';
import type { ConceptCard } from '@shared/api.interface';
import { conceptsWordSections } from './concept-word-sections';
import { regulatorySourceCheckedAt } from './regulatory-review';
import { renderConceptGraph, type GraphPng } from './concept-word-image';

export const DOCX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const mainType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const wordNs = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const relationNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const officeRelations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function run(text: string, bold = false) {
  return '<w:r>' + (bold ? '<w:rPr><w:b/></w:rPr>' : '') +
    text.split(/\r?\n/).map(line => '<w:t xml:space="preserve">' + escapeXml(line) + '</w:t>').join('<w:br/>') + '</w:r>';
}

function paragraph(text: string, options: { style?: string; label?: string } = {}) {
  return '<w:p>' + (options.style ? '<w:pPr><w:pStyle w:val="' + options.style + '"/></w:pPr>' : '') +
    (options.label ? run(options.label + '：', true) : '') + run(text) + '</w:p>';
}

function drawing(image: GraphPng, index: number) {
  const factor = Math.min(6_000_000 / image.width, 6_100_000 / image.height);
  const width = Math.round(image.width * factor);
  const height = Math.round(image.height * factor);
  const size = `cx="${width}" cy="${height}"`;
  const name = '机会逻辑图 ' + index;
  return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>
    <wp:inline distT="0" distB="0" distL="0" distR="0">
      <wp:extent ${size}/><wp:docPr id="${index}" name="${name}" descr="机会资料、判断依据与概念之间的关系"/>
      <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <pic:pic><pic:nvPicPr><pic:cNvPr id="${index}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill><a:blip r:embed="rIdGraph${index}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
        </pic:pic>
      </a:graphicData></a:graphic>
    </wp:inline>
  </w:drawing></w:r></w:p>`;
}

export async function writeWord(title: string, sections: Array<{id?:string;title:string;fields:Array<{label:string;value:string}>}>, images:GraphPng[] = []) {
  const zip = new JSZip();
  const imageRelationships = images.map((image, index) => {
    const target = `media/opportunity-graph-${index + 1}.png`;
    zip.file('word/' + target, image.buffer);
    return `<Relationship Id="rIdGraph${index + 1}" Type="${officeRelations}/image" Target="${target}"/>`;
  }).join('');
  zip.file('[Content_Types].xml', xml + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    (images.length ? '<Default Extension="png" ContentType="image/png"/>' : '') +
    '<Override PartName="/word/document.xml" ContentType="' + mainType + '"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', xml + '<Relationships xmlns="' + relationNs + '"><Relationship Id="rId1" Type="' + officeRelations + '/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', xml + '<Relationships xmlns="' + relationNs + '"><Relationship Id="rId1" Type="' + officeRelations + '/styles" Target="styles.xml"/>' + imageRelationships + '</Relationships>');
  zip.file('word/styles.xml', xml + '<w:styles xmlns:w="' + wordNs + '">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="等线"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>');
  const body = sections.map(section => paragraph(section.title, { style: 'Heading1' }) +
    (section.id === 'evidence' ? images.map((image, index) => drawing(image, index + 1)).join('') : '') +
    section.fields.map(({ label, value }) => paragraph(value, { label })).join(''));
  const drawingNamespaces = ' xmlns:r="' + officeRelations + '"' +
    ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"' +
    ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"' +
    ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  zip.file('word/document.xml', xml + '<w:document xmlns:w="' + wordNs + '"' + drawingNamespaces + '><w:body>' +
    paragraph(title, { style: 'Title' }) + body.join('') +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function conceptDocx(card: ConceptCard, checkedAt: string | null) {
  const { sections, graph } = conceptsWordSections(card, checkedAt);
  return writeWord(card.name,sections,await renderConceptGraph(graph));
}

export async function conceptWordDownload(cards: ConceptCard[]) {
  const checkedAt = await regulatorySourceCheckedAt();
  const filename = (name: string) => Array.from(name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim())
    .filter(char => !/[\uD800-\uDFFF]/u.test(char)).slice(0, 60).join('').replace(/[. ]+$/g, '') || '概念卡';
  if (cards.length === 1) {
    return { buffer: await conceptDocx(cards[0], checkedAt), filename: filename(cards[0].name) + '.docx', mime: DOCX_CONTENT_TYPE };
  }
  const zip = new JSZip();
  for (const [index, card] of cards.entries()) {
    zip.file(String(index + 1).padStart(2, '0') + ' ' + filename(card.name) + '.docx', await conceptDocx(card, checkedAt));
  }
  return { buffer: await zip.generateAsync({ type: 'nodebuffer' }), filename: '概念卡-' + cards.length + '份.zip', mime: 'application/zip' };
}
