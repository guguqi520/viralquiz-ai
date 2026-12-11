"""Small HTML helpers for security controls whose attribute order is irrelevant."""
from html.parser import HTMLParser


class DocumentElements(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.elements = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))

    def by_id(self, element_id):
        matches = [(tag, attrs) for tag, attrs in self.elements
                   if attrs.get("id") == element_id]
        if len(matches) != 1:
            raise AssertionError(f"Expected one #{element_id}, found {len(matches)}")
        return matches[0]
