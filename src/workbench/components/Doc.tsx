import React from "react"
import Markdown, { type Components } from "react-markdown"
import { useTranslation } from "react-i18next"
import { cn } from "../ui/lib/utils"

type DocProps = {
  fieldSpec: {
    doc?: string
    values?: {
      [key: string]: {
        doc?: string
      }
    }
    docUrl?: string
    docUrlLinkText?: string
  }
}

const markdownComponents: Components = {
  a: ({ node: _node, className, children, ...props }) => (
    <a
      {...props}
      target="_blank"
      className={className ? `text-primary underline ${className}` : "text-primary underline"}
    >{children ?? props.href}</a>
  ),
  code: ({ className, children, ...props }) => (
    <code
      {...props}
      className={cn("rounded-sm bg-muted px-1 py-0.5 font-mono text-body-sm", className)}
    >
      {children}
    </code>
  ),
}

const Doc: React.FC<DocProps> = ({ fieldSpec }) => {
  const { t } = useTranslation()
  const { doc, values, docUrl, docUrlLinkText } = fieldSpec

  const renderValues = !!values && !Array.isArray(values)

  return (
    <div className="flex flex-col gap-3 text-body-sm text-muted-foreground">
      {doc && (
        <div className="max-w-none">
          <div data-wd-key="spec-field-doc" className="leading-snug [&_p]:my-0">
            <Markdown
              components={markdownComponents}
              // The style spec's relative illustrations live on its docs site, outside the npm package.
              allowElement={node => node.tagName !== "img" || !String(node.properties.src).startsWith("assets/")}
            >{t(doc)}</Markdown>
          </div>
          {renderValues && (
            <ul className="mt-2 flex list-none flex-col gap-2">
              {Object.entries(
                (values && typeof values === "object" ? values : {}) as Record<
                  string,
                  { doc?: string }
                >,
              ).map(([key, value]) => (
                <li key={key} className="flex flex-col gap-1">
                  <code className="w-fit rounded-sm bg-muted px-1.5 py-0.5 font-mono text-body-sm font-semibold">
                    {JSON.stringify(key)}
                  </code>
                  <div className="border-l-2 border-muted pl-2">
                    {value.doc ? t(value.doc) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {docUrl && docUrlLinkText && (
        <div className="pt-2 italic">
          <a
            href={docUrl}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline hover:text-primary/80"
          >
            {t(docUrlLinkText)}
          </a>
        </div>
      )}
    </div>
  )
}

export default Doc
