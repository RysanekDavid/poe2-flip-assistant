"""Deterministic, heading-aware Markdown chunking over the manifest-listed corpus."""

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from src.retrieval.manifest import CorpusEntry, load_manifest

_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
# The adversarial log lists refuted AND unverified claims next to confirmed ones; its heading
# keeps the whole log out of retrieval so a refuted claim can never be cited as fact.
# The recipe shortlist argues from creators' costs and sale prices, so it goes as a whole.
_EXCLUDED = re.compile(
    r"refuted|open questions?|unverified|adversarial verification|recipe candidates", re.I
)
# Anchored to the start of a list item or paragraph: a log entry that *is* a refuted claim.
# An in-place correction that merely mentions a refutation mid-sentence stays ingested.
_REFUTED_ENTRY = re.compile(r"^(\s*)(?:(?:[-*+]|\d+[.)])\s+)?(?:\*\*REFUTED\*\*|\[REFUTED\])")
# Creators' craft costs and sale prices are dated anecdotes the app does not stand behind.
_MONEY_ENTRY = re.compile(r"^(\s*)[-*+]\s+(?:Economics|Creator claims?)\b")
# A warning written on the same line as the money still has to reach the player.
_WARNING_TAIL = re.compile(r"\b(?:Unverified|Creator wrong):.*")


@dataclass(frozen=True)
class MarkdownSection:
    """One source section before size-based splitting."""

    source: str
    heading: str
    content: str


def load_corpus(corpus_dir: Path) -> list[Document]:
    """Load and split every manifest-listed Markdown file in manifest order."""
    if not corpus_dir.is_dir():
        raise FileNotFoundError(f"Knowledge corpus directory does not exist: {corpus_dir}")
    documents: list[Document] = []
    for entry in load_manifest(corpus_dir).corpus:
        path = corpus_dir / entry.path
        if not path.is_file():
            raise FileNotFoundError(f"Manifest-listed knowledge file is missing: {entry.path}")
        documents.extend(_documents_for_file(path, entry))
    if not documents:
        raise RuntimeError(f"Knowledge corpus contains no usable Markdown chunks: {corpus_dir}")
    return documents


def _documents_for_file(path: Path, entry: CorpusEntry) -> list[Document]:
    sections = parse_sections(path.read_text(encoding="utf-8"), entry.path)
    kept = [_without_dropped(section) for section in sections if not _excluded(section)]
    base_docs = [_section_document(section, entry) for section in kept if section is not None]
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1_000,
        chunk_overlap=150,
        add_start_index=True,
        separators=["\n## ", "\n### ", "\n\n", "\n", ". ", " "],
    )
    chunks = splitter.split_documents(base_docs)
    return _assign_chunk_ids(chunks)


def parse_sections(markdown: str, source: str) -> list[MarkdownSection]:
    """Split Markdown at headings while preserving table and paragraph text."""
    sections: list[MarkdownSection] = []
    heading = "Document"
    buffer: list[str] = []
    for line in markdown.splitlines():
        match = _HEADING.match(line)
        if match and buffer:
            _append_section(sections, source, heading, buffer)
            buffer = []
        if match:
            heading = match.group(2).strip()
        buffer.append(line)
    _append_section(sections, source, heading, buffer)
    return sections


def _append_section(
    sections: list[MarkdownSection], source: str, heading: str, lines: list[str]
) -> None:
    content = "\n".join(lines).strip()
    if content:
        sections.append(MarkdownSection(source=source, heading=heading, content=content))


def _section_document(section: MarkdownSection, entry: CorpusEntry) -> Document:
    evidence_id = f"{section.source}#{_slug(section.heading)}"
    return Document(
        page_content=section.content,
        metadata={
            "source": section.source,
            "heading": section.heading,
            "evidence_id": evidence_id,
            "content_hash": hashlib.sha256(section.content.encode()).hexdigest(),
            # Stamps travel with every chunk so a citation can say which patch/league it is from.
            "patch": entry.patch,
            "league": entry.league,
            "stamped_at": entry.stamped_at.isoformat(),
        },
    )


def _assign_chunk_ids(chunks: list[Document]) -> list[Document]:
    counts: dict[str, int] = {}
    for chunk in chunks:
        evidence_id = str(chunk.metadata["evidence_id"])
        part = counts.get(evidence_id, 0) + 1
        counts[evidence_id] = part
        chunk.metadata["chunk_id"] = f"{evidence_id}#part-{part}"
    return chunks


def _excluded(section: MarkdownSection) -> bool:
    return bool(_EXCLUDED.search(section.heading))


def _without_dropped(section: MarkdownSection) -> MarkdownSection | None:
    """Drop refuted and money entries with their follow-up lines; None when nothing else is left."""
    kept: list[str] = []
    dropped_indent: int | None = None
    for line in section.content.splitlines():
        indent = len(line) - len(line.lstrip())
        if dropped_indent is not None and line.strip() and indent > dropped_indent:
            continue
        dropped_indent = None
        money = _MONEY_ENTRY.match(line)
        match = money or _REFUTED_ENTRY.match(line)
        if match:
            dropped_indent = len(match.group(1))
            warning = _WARNING_TAIL.search(line) if money else None
            if warning:
                kept.append(f"{match.group(1)}- {warning.group(0)}")
            continue
        kept.append(line)
    content = "\n".join(kept).strip()
    if content == section.content:
        return section
    # A section that held only dropped entries would otherwise survive as a bare heading.
    if not content or _HEADING.match(content):
        return None
    return MarkdownSection(source=section.source, heading=section.heading, content=content)


def _slug(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return normalized or "document"
