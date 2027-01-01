import {invoiceSignatureScript} from '../src/utils/invoiceSignature';
test('crops blank margins and darkens ink while preserving white', () => {
 const data = new Uint8ClampedArray(100 * 60 * 4).fill(255);
 for(let y=25;y<35;y++) for(let x=40;x<60;x++){const i=(y*100+x)*4;data[i]=data[i+1]=data[i+2]=100;}
 const context={fillRect:jest.fn(),drawImage:jest.fn(),getImageData:()=>({data}),putImageData:jest.fn()};
 const canvases=[];
 const document={createElement:()=>{const c={getContext:()=>context,toDataURL:()=> 'data:image/png;base64,cropped'};canvases.push(c);return c;}};
 const window={};
 new Function('window','document',invoiceSignatureScript)(window,document);
 const img={dataset:{},naturalWidth:100,naturalHeight:60};
 window.prepareInvoiceSignature(img);
 expect(canvases[1].width).toBe(22);
 expect(canvases[1].height).toBe(12);
 expect(data[0]).toBe(255);
 expect(data[(25*100+40)*4]).toBe(0);
 expect(img.src).toContain('cropped');
});
test('keeps the original image if canvas access is blocked', () => {
 const window={};const document={createElement:()=>({getContext:()=>{throw new Error('CORS');}})};
 new Function('window','document',invoiceSignatureScript)(window,document);
 const img={dataset:{},naturalWidth:100,naturalHeight:60,src:'original'};
 expect(()=>window.prepareInvoiceSignature(img)).not.toThrow();
 expect(img.src).toBe('original');
});
