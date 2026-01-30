
import React, { useState, useRef, useCallback } from 'react';
import { AppStatus, ImageState, ProcessingOptions } from './types';
import { editImage } from './services/geminiService';

const App: React.FC = () => {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [image, setImage] = useState<ImageState>({
    originalUrl: null,
    editedUrl: null,
    mimeType: 'image/jpeg',
    base64: null,
  });
  const [prompt, setPrompt] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  
  // Specs from user prompt: height 150, width 120, 50kb
  const [options, setOptions] = useState<ProcessingOptions>({
    width: 120,
    height: 150,
    maxFileSizeKb: 50,
    format: 'image/jpeg'
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatus(AppStatus.UPLOADING);
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      const base64 = result.split(',')[1];
      setImage({
        originalUrl: result,
        editedUrl: null,
        mimeType: file.type,
        base64: base64,
      });
      setStatus(AppStatus.IDLE);
    };
    reader.onerror = () => {
      setErrorMessage("Failed to read file.");
      setStatus(AppStatus.ERROR);
    };
    reader.readAsDataURL(file);
  };

  const handleAIEdit = async () => {
    if (!image.base64 || !prompt) return;

    setStatus(AppStatus.AI_PROCESSING);
    setErrorMessage('');

    try {
      const editedBase64 = await editImage(image.base64, image.mimeType, prompt);
      setImage(prev => ({ ...prev, editedUrl: editedBase64 }));
      setStatus(AppStatus.IDLE);
    } catch (err: any) {
      setErrorMessage(err.message || "AI processing failed. Please try again.");
      setStatus(AppStatus.ERROR);
    }
  };

  const downloadProcessedImage = useCallback(async (url: string) => {
    setStatus(AppStatus.EXPORTING);
    try {
      const img = new Image();
      img.src = url;
      await new Promise((resolve) => (img.onload = resolve));

      const canvas = document.createElement('canvas');
      canvas.width = options.width;
      canvas.height = options.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Could not create canvas context");

      // Draw and resize
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Recursive compression to hit target size (crude but effective)
      let quality = 0.95;
      let finalBlob: Blob | null = null;
      
      const compress = async (q: number): Promise<Blob> => {
        return new Promise((resolve) => {
          canvas.toBlob((blob) => resolve(blob!), options.format, q);
        });
      };

      finalBlob = await compress(quality);
      while (finalBlob.size > options.maxFileSizeKb * 1024 && quality > 0.1) {
        quality -= 0.05;
        finalBlob = await compress(quality);
      }

      const downloadUrl = URL.createObjectURL(finalBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `edited_photo_${options.width}x${options.height}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
      
      setStatus(AppStatus.IDLE);
    } catch (err) {
      setErrorMessage("Export failed.");
      setStatus(AppStatus.ERROR);
    }
  }, [options]);

  const applyPresetPrompt = (preset: string) => {
    setPrompt(preset);
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
              <i className="fas fa-magic"></i>
            </div>
            <h1 className="font-bold text-xl text-gray-800 tracking-tight">AI Photo Studio</h1>
          </div>
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wider hidden sm:block">
            Powered by Gemini 2.5 Flash
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input & Controls */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white rounded-xl shadow-sm border p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <i className="fas fa-upload text-indigo-500"></i> Upload Photo
            </h2>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50 transition-all group"
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*" 
                onChange={handleFileUpload}
              />
              <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3 group-hover:bg-indigo-100 group-hover:text-indigo-600 transition-colors">
                <i className="fas fa-image text-xl"></i>
              </div>
              <p className="text-sm font-medium text-gray-600">Click to upload or drag & drop</p>
              <p className="text-xs text-gray-400 mt-1">JPG, PNG or WEBP</p>
            </div>
          </section>

          <section className="bg-white rounded-xl shadow-sm border p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <i className="fas fa-sliders text-indigo-500"></i> Transformation
            </h2>
            
            <label className="block text-sm font-medium text-gray-700 mb-2">Instructions for AI</label>
            <textarea 
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Example: Background white kore formal dress kore dau..."
              className="w-full h-24 p-3 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none"
            />
            
            <div className="mt-3 flex flex-wrap gap-2">
              <button 
                onClick={() => applyPresetPrompt("Make the background solid white and change the person's outfit to a formal black suit with a white shirt and red tie.")}
                className="text-[10px] px-2 py-1 bg-indigo-50 text-indigo-700 rounded-full hover:bg-indigo-100"
              >
                Passport Mode
              </button>
              <button 
                onClick={() => applyPresetPrompt("Remove the background and make it plain white.")}
                className="text-[10px] px-2 py-1 bg-indigo-50 text-indigo-700 rounded-full hover:bg-indigo-100"
              >
                White BG
              </button>
              <button 
                onClick={() => applyPresetPrompt("Enhance image quality and fix lighting.")}
                className="text-[10px] px-2 py-1 bg-indigo-50 text-indigo-700 rounded-full hover:bg-indigo-100"
              >
                Enhance
              </button>
            </div>

            <button 
              disabled={!image.base64 || !prompt || status !== AppStatus.IDLE}
              onClick={handleAIEdit}
              className="w-full mt-6 bg-indigo-600 text-white font-semibold py-3 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-indigo-200 flex items-center justify-center gap-2"
            >
              {status === AppStatus.AI_PROCESSING ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i> Processing...
                </>
              ) : (
                <>
                  <i className="fas fa-wand-magic-sparkles"></i> Apply AI Magic
                </>
              )}
            </button>
          </section>

          <section className="bg-white rounded-xl shadow-sm border p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <i className="fas fa-download text-indigo-500"></i> Export Settings
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-500 font-bold block mb-1">WIDTH (PX)</label>
                <input 
                  type="number" 
                  value={options.width} 
                  onChange={(e) => setOptions(prev => ({ ...prev, width: parseInt(e.target.value) }))}
                  className="w-full p-2 border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 font-bold block mb-1">HEIGHT (PX)</label>
                <input 
                  type="number" 
                  value={options.height} 
                  onChange={(e) => setOptions(prev => ({ ...prev, height: parseInt(e.target.value) }))}
                  className="w-full p-2 border rounded-md text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 font-bold block mb-1">TARGET FILE SIZE (KB)</label>
                <input 
                  type="number" 
                  value={options.maxFileSizeKb} 
                  onChange={(e) => setOptions(prev => ({ ...prev, maxFileSizeKb: parseInt(e.target.value) }))}
                  className="w-full p-2 border rounded-md text-sm"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Preview Area */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {errorMessage && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-3">
              <i className="fas fa-circle-exclamation text-lg"></i>
              <span className="text-sm">{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-full">
            {/* Original Preview */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b bg-gray-50 flex justify-between items-center">
                <span className="text-xs font-bold text-gray-500 uppercase">Original Photo</span>
                {image.originalUrl && (
                  <button 
                    onClick={() => setImage({ originalUrl: null, editedUrl: null, mimeType: 'image/jpeg', base64: null })}
                    className="text-gray-400 hover:text-red-500"
                  >
                    <i className="fas fa-trash-alt"></i>
                  </button>
                )}
              </div>
              <div className="flex-1 flex items-center justify-center p-4 bg-gray-100 min-h-[400px]">
                {image.originalUrl ? (
                  <img src={image.originalUrl} alt="Original" className="max-w-full max-h-full rounded shadow-sm object-contain" />
                ) : (
                  <div className="text-center">
                    <i className="fas fa-image text-4xl text-gray-300 mb-2"></i>
                    <p className="text-xs text-gray-400">No image uploaded</p>
                  </div>
                )}
              </div>
            </div>

            {/* AI Result Preview */}
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b bg-indigo-50 flex justify-between items-center">
                <span className="text-xs font-bold text-indigo-600 uppercase">AI Processed</span>
                {image.editedUrl && (
                  <span className="flex items-center gap-1 text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                    <i className="fas fa-check"></i> READY
                  </span>
                )}
              </div>
              <div className="flex-1 flex items-center justify-center p-4 bg-gray-100 relative min-h-[400px]">
                {status === AppStatus.AI_PROCESSING && (
                  <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center gap-4 text-center p-6">
                    <div className="relative">
                      <div className="w-16 h-16 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                      <i className="fas fa-robot absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-indigo-600"></i>
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-800">AI is thinking...</h3>
                      <p className="text-xs text-gray-500 max-w-xs mt-1">
                        We're transforming your photo using Gemini's advanced image generation models. This might take a few seconds.
                      </p>
                    </div>
                  </div>
                )}

                {image.editedUrl ? (
                  <img src={image.editedUrl} alt="AI Edited" className="max-w-full max-h-full rounded shadow-md object-contain" />
                ) : (
                  <div className="text-center">
                    <i className="fas fa-magic text-4xl text-gray-300 mb-2"></i>
                    <p className="text-xs text-gray-400">Processed image will appear here</p>
                  </div>
                )}
              </div>
              <div className="p-4 border-t">
                <button 
                  disabled={!image.editedUrl || status !== AppStatus.IDLE}
                  onClick={() => downloadProcessedImage(image.editedUrl!)}
                  className="w-full bg-green-600 text-white font-bold py-3 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                   {status === AppStatus.EXPORTING ? (
                    <><i className="fas fa-spinner fa-spin"></i> Saving...</>
                   ) : (
                    <><i className="fas fa-download"></i> Export {options.width}x{options.height} ({options.maxFileSizeKb}KB)</>
                   )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto px-4 mt-12 text-center text-gray-400 text-sm">
        <p>&copy; 2024 Gemini AI Photo Studio. All rights reserved.</p>
        <p className="mt-1">Powered by Google Gemini 2.5 Flash Image editing capabilities.</p>
      </footer>
    </div>
  );
};

export default App;
