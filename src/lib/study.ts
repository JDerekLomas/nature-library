// "Study view" for classes in the Apothecary (see src/components/school/StudyView.tsx).
export const STUDY_KEY = "nl-study";

/** Runs before first paint, from the layout: a link from a lesson, or an earlier one in this tab, switches the view on. */
export const STUDY_SCRIPT = `try{if(new URLSearchParams(location.search).get("study")==="1")sessionStorage.setItem("${STUDY_KEY}","1");if(sessionStorage.getItem("${STUDY_KEY}")==="1")document.documentElement.dataset.study="1"}catch(e){}`;
