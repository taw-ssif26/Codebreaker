"use client";
import dynamic from "next/dynamic";

const Monaco = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="editor-loading mono">INITIALIZING PYTHON EDITOR…</div>,
});

export default function CodeEditor({value,onChange,readOnly=false}:{value:string;onChange:(value:string)=>void;readOnly?:boolean}){
  return <div className="monaco-wrap">
    <Monaco
      height="286px"
      language="python"
      theme="cb-night"
      beforeMount={(monaco)=>{
        monaco.editor.defineTheme("cb-night",{base:"vs-dark",inherit:true,rules:[
          {token:"comment",foreground:"5f7f93",fontStyle:"italic"},
          {token:"keyword",foreground:"7fe7ff"},
          {token:"number",foreground:"ffcf7a"},
          {token:"string",foreground:"8ef0c4"},
        ],colors:{
          "editor.background":"#061020","editor.lineHighlightBackground":"#0a1d33",
          "editorLineNumber.foreground":"#3f657e","editorLineNumber.activeForeground":"#7fe7ff",
          "editorCursor.foreground":"#39e6ff","editor.selectionBackground":"#124a66",
        }});
      }}
      value={value}
      onChange={(v)=>onChange(v??"")}
      options={{
        minimap:{enabled:false},fontSize:13,lineHeight:21,scrollBeyondLastLine:false,
        automaticLayout:true,wordWrap:"off",tabSize:4,insertSpaces:true,readOnly,
        // Beginners type indentation themselves; automatic re-indent and
        // auto-closing brackets fight the mission scaffolding.
        autoIndent:"none",formatOnPaste:false,formatOnType:false,
        autoClosingBrackets:"never",autoClosingQuotes:"never",autoSurround:"never",
        quickSuggestions:false,suggestOnTriggerCharacters:false,acceptSuggestionOnEnter:"off",
        lineNumbers:"on",renderLineHighlight:"gutter",glyphMargin:false,
        folding:false,overviewRulerLanes:0,hideCursorInOverviewRuler:true,
        scrollbar:{verticalScrollbarSize:7,horizontalScrollbarSize:7},
        padding:{top:12,bottom:12},
      }}
    />
  </div>;
}
