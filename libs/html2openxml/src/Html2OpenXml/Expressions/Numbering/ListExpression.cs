/* Copyright (C) Olivier Nizet https://github.com/onizet/html2openxml - All Rights Reserved
 * 
 * This source is subject to the Microsoft Permissive License.
 * Please see the License.txt file for more information.
 * All other rights reserved.
 * 
 * THIS CODE AND INFORMATION ARE PROVIDED "AS IS" WITHOUT WARRANTY OF ANY 
 * KIND, EITHER EXPRESSED OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND/OR FITNESS FOR A
 * PARTICULAR PURPOSE.
 */
using System;
using System.Collections.Generic;
using System.Linq;
using AngleSharp.Dom;
using AngleSharp.Html.Dom;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Wordprocessing;

namespace HtmlToOpenXml.Custom.Expressions;

/// <summary>
/// Process the ordered <c>ol</c> and unordered <c>ul</c> list.
/// </summary>
sealed class ListExpression(IHtmlElement node) : NumberingExpressionBase(node)
{
#if NET5_0_OR_GREATER
    readonly record struct ListContext(string Name, int AbsNumId, int InstanceId, int Level, DirectionMode? Dir);
#else
    readonly struct ListContext(string listName, int absNumId, int instanceId, int level, DirectionMode? dir)
    {
        public readonly string Name = listName;
        public readonly int AbsNumId = absNumId;
        public readonly int InstanceId = instanceId;
        public readonly int Level = level;
        public readonly DirectionMode? Dir = dir;
    }
#endif

    // https://www.w3schools.com/cssref/playdemo.php?filename=playcss_list-style-type
    // https://answers.microsoft.com/en-us/msoffice/forum/all/custom-list-number-style/21a54399-4404-4c37-8843-2ccaaf827485
    // Image bullet: http://officeopenxml.com/WPnumbering-imagesAsSymbol.php
    private static readonly HashSet<string> supportedListTypes = 
        ["disc", "decimal", "square", "circle",
         "lower-alpha", "upper-alpha", "lower-latin", "upper-latin",
         "lower-roman", "upper-roman",
         "decimal-tiered" /* not W3C compliant */];
    private ParagraphStyleId? listParagraphStyleId;


    public override IEnumerable<OpenXmlElement> Interpret(ParsingContext context)
    {
        var liNodes = node.Children.Where(n => n.LocalName.Equals("li", StringComparison.OrdinalIgnoreCase));
        if (!liNodes.Any()) yield break;

        // W3C requires that nested list stands below a `li` element but some editors
        // don't care to respect the standard. Let's reparent those lists
        var nestedList = node.Children.Where(n => 
            n.LocalName.Equals("ol", StringComparison.OrdinalIgnoreCase) || 
            n.LocalName.Equals("ul", StringComparison.OrdinalIgnoreCase));
        if (nestedList.Any())
        {
            foreach (var list in nestedList)
                list.PreviousElementSibling?.AppendChild(list);
        }

        var listContext = context.Properties<ListContext>("listContext");
        var parentContext = listContext;
        var listStyle = GetListName(node, listContext.Name);
        
        // Check if this is a nested list by examining the DOM structure
        // A list is nested if it has an ancestor that is also a list element
        bool isNestedList = HasListAncestor(node);
        
        // Top-level lists should always get new numbering instances
        // Nested lists should continue with existing numbering but increment level
        bool isTopLevelList = !isNestedList;
        
        if (isTopLevelList)
        {
            // For top-level lists, always create a completely new numbering instance
            // This ensures each <ol> starts fresh numbering (1,2,3) instead of continuing (7,8,9)
            
            // CRITICAL FIX: Clear the knownAbsNumIds cache to force creation of unique AbstractNum
            // This prevents context pollution where multiple lists share the same AbstractNum template
            var knownAbsNumIds = context.Properties<Dictionary<string, int>>("knownAbsNumIds");
            if (knownAbsNumIds != null && knownAbsNumIds.ContainsKey(listStyle))
            {
                knownAbsNumIds.Remove(listStyle);
                context.Properties("knownAbsNumIds", knownAbsNumIds);
            }
            
            var abstractNumId = GetOrCreateListTemplate(context, listStyle);
            
            // Create new instance directly without reusing existing instances
            var instanceId = IncrementInstanceId(context, abstractNumId, isReusable: false);
            var dir = node.GetTextDirection();
            listContext = new ListContext(listStyle, abstractNumId, instanceId, 1, dir); // Level 1 for top-level
            
            // Create the numbering instance in the document with start value 1
            var numbering = context.MainPart.NumberingDefinitionsPart!.Numbering;
            numbering.Append(
                new NumberingInstance(
                    new AbstractNumId() { Val = abstractNumId },
                    new LevelOverride(
                        new StartOverrideNumberingValue() { Val = 1 }
                    ) { LevelIndex = 0 }
                )
                { NumberID = instanceId });
            
            listParagraphStyleId = GetStyleIdForListItem(context.DocumentStyle, node, defaultIfEmpty: false);
            
            // Update the current level formatting for the initial list style
            UpdateNumberingDefinitionLevel(context, listContext.AbsNumId, listContext.Level - 1, listStyle);
        }
        else
        {
            // Continue with existing numbering instance but increment level for nested lists
            var dir = node.GetTextDirection();
            var newLevel = listContext.Level + 1;
            
            listContext = new ListContext(listStyle, listContext.AbsNumId, 
                listContext.InstanceId, newLevel, dir ?? listContext.Dir);
            
            // Update the numbering definition for the level that list items will actually use
            // List items use (level - 1) so we need to update (newLevel - 1)
            UpdateNumberingDefinitionLevel(context, listContext.AbsNumId, newLevel - 1, listStyle);
        }

        context.Properties("listContext", listContext);

        // +1 because index starts on 1 and not 0
        var level = Math.Min(listContext.Level, MaxLevel+1);
        foreach (IHtmlElement liNode in liNodes.Cast<IHtmlElement>())
        {
            var expression = new BlockElementExpression(liNode);
            var childElements = expression.Interpret(context);
            if (!childElements.Any()) continue;

            // ensure to filter out any non-paragraph like any nested table
            var paragraphs = childElements.OfType<Paragraph>();
            var listItemStyleId = GetStyleIdForListItem(context.DocumentStyle, liNode);

            if (paragraphs.Any())
            {
                var p = paragraphs.First();
                p.ParagraphProperties ??= new();
                p.ParagraphProperties.ParagraphStyleId = listItemStyleId;
                p.ParagraphProperties!.NumberingProperties ??= new NumberingProperties {
                    NumberingLevelReference = new() { Val = level - 1 },
                    NumberingId = new() { Val = listContext.InstanceId }
                };
                if (listContext.Dir.HasValue) {
                    p.ParagraphProperties.BiDi = new() {
                        Val = OnOffValue.FromBoolean(listContext.Dir == DirectionMode.Rtl)
                    };
                }
            }

            // any standalone paragraphs must be aligned (indented) along its current level
            foreach (var p in paragraphs.Skip(1))
            {
                // if this is a list item paragraph, skip it
                if (p.ParagraphProperties?.NumberingProperties is not null)
                    continue;

                p.ParagraphProperties ??= new();
                p.ParagraphProperties.ParagraphStyleId ??= (ParagraphStyleId?) listItemStyleId!.CloneNode(true);
                p.ParagraphProperties.Indentation = new() {
                    Left = (level * Indentation * 2).ToString()
                };
            }

            foreach (var child in childElements)
                yield return child;
        }

        context.Properties("listContext", parentContext);
    }

    /// <summary>
    /// Create a new instance of a list template.
    /// </summary>
    private ListContext ConcretiseInstance(ParsingContext context, int abstractNumId, string listStyle, int currentLevel)
    {
        ListContext listContext;

        var instanceId = GetListInstance(abstractNumId);
        int overrideLevelIndex = 0;
        var isOrderedTag = node.NodeName.Equals("ol", StringComparison.OrdinalIgnoreCase);
        var dir = node.GetTextDirection();
        if (!instanceId.HasValue || context.Converter.ContinueNumbering == false)
        {
            // create a new instance of that list template
            instanceId = IncrementInstanceId(context, abstractNumId, isReusable: context.Converter.ContinueNumbering);
            listContext = new ListContext(listStyle, abstractNumId, instanceId.Value, currentLevel + 1, dir);
        }
        else
            // if the previous element is the same list style,
            // we must restart the ordering to 0
            if (node.IsPrecededByListElement(out var precedingElement)
                && GetListName(precedingElement!) == listStyle)
        {
            instanceId = IncrementInstanceId(context, abstractNumId, isReusable: false);
            listContext =  new ListContext(listStyle, abstractNumId, instanceId.Value, 1, dir);
        }
        // be sure to restart to 1 any nested ordered list
        else if (currentLevel > 0 && isOrderedTag)
        {
            instanceId = IncrementInstanceId(context, abstractNumId, isReusable: false);
            overrideLevelIndex = currentLevel;
            listContext = new ListContext(listStyle, abstractNumId, instanceId.Value, currentLevel + 1, dir);
        }
        else
        {
            return new ListContext(listStyle, abstractNumId, instanceId.Value, currentLevel + 1, dir);
        }

        int startValue = 1;
        if (isOrderedTag)
        {
            var startAttribute = node.GetAttribute("start");
            if (startAttribute != null && int.TryParse(startAttribute, out var val) && val > 1)
                startValue = val;
        }

        var numbering = context.MainPart.NumberingDefinitionsPart!.Numbering;
        numbering.Append(
            new NumberingInstance(
                new AbstractNumId() { Val = abstractNumId },
                new LevelOverride(
                    new StartOverrideNumberingValue() { Val = startValue }
                ) { LevelIndex = overrideLevelIndex }
            )
            { NumberID = instanceId.Value });

        return listContext;
    }

    /// <summary>
    /// Resolve the list style to determine which NumberList style to apply.
    /// </summary>
    private static string GetListName(IElement listNode, string? parentName = null)
    {
        var styleAttributes = listNode.GetStyles();
        string? type = styleAttributes["list-style-type"];

        if (string.IsNullOrEmpty(type) || !supportedListTypes.Contains(type!))
        {
            if (parentName != null && IsCascadingStyle(parentName))
                return parentName!;

            bool orderedList = listNode.NodeName.Equals("ol", StringComparison.OrdinalIgnoreCase);
            type = orderedList? "decimal" : "disc";
        }

        return type!;
    }

    /// <summary>
    /// Resolve the <see cref="ParagraphStyleId"/> of a list element node, 
    /// based on its css class if provided and if matching.
    /// </summary>
    private ParagraphStyleId? GetStyleIdForListItem(WordDocumentStyle documentStyle, IHtmlElement liNode, bool defaultIfEmpty = true)
    {
        if (listParagraphStyleId != null)
            return (ParagraphStyleId) listParagraphStyleId.Clone();

        foreach(var clsName in liNode.ClassList)
        {
            var styleId = documentStyle.GetStyle(clsName, StyleValues.Paragraph, ignoreCase: true);
            if (styleId != null)
                return new ParagraphStyleId { Val = styleId };
        }

        if (!defaultIfEmpty) return null;
        return documentStyle.GetParagraphStyle(documentStyle.DefaultStyles.ListParagraphStyle);
    }

    /// <summary>
    /// Gets whether the given style is automatically promoted to child lists.
    /// </summary>
    private static bool IsCascadingStyle(string styleName)
    {
        return styleName == "decimal-tiered";
    }

    /// <summary>
    /// Checks if the list node has an explicit style attribute that defines list-style-type.
    /// </summary>
    private static bool HasExplicitListStyle(IElement listNode)
    {
        var styleAttributes = listNode.GetStyles();
        return !string.IsNullOrEmpty(styleAttributes["list-style-type"]);
    }

    /// <summary>
    /// Creates or retrieves a multilevel list template that combines different styles at different levels.
    /// </summary>
    private int GetOrCreateMultilevelListTemplate(ParsingContext context, string parentStyle, string nestedStyle, int nestedLevel)
    {
        // For now, use the nested style's template and rely on proper level assignment
        // This is a simpler approach that works with the existing infrastructure
        return GetOrCreateListTemplate(context, nestedStyle);
    }

    /// <summary>
    /// Updates a specific level in an existing numbering definition to use the correct formatting.
    /// </summary>
    private void UpdateNumberingDefinitionLevel(ParsingContext context, int abstractNumId, int levelIndex, string listStyle)
    {
        var numbering = context.MainPart.NumberingDefinitionsPart!.Numbering;
        var abstractNum = numbering.Elements<AbstractNum>().FirstOrDefault(a => a.AbstractNumberId == abstractNumId);
        
        if (abstractNum == null) return;

        // Find existing level or create if needed
        var level = abstractNum.Elements<Level>().FirstOrDefault(l => l.LevelIndex == levelIndex);
        if (level == null) 
        {
            // Create new level based on template
            level = CreateNewLevel(abstractNum, levelIndex);
            if (level == null) return;
        }

        // Update the level formatting based on the new list style
        var (formatValue, textPattern) = GetNumberingFormatForStyle(listStyle);
        
        // Update the numbering format
        if (level.NumberingFormat != null)
            level.NumberingFormat.Val = formatValue;
        else
            level.NumberingFormat = new NumberingFormat { Val = formatValue };
        
        // Update the level text - convert pattern to proper OpenXML format
        var levelText = textPattern.Replace("{0}", $"{levelIndex + 1}");
        if (level.LevelText != null)
            level.LevelText.Val = levelText;
        else
            level.LevelText = new LevelText { Val = levelText };
    }

    /// <summary>
    /// Checks if the current list element has a list ancestor (is nested within another list).
    /// </summary>
    private bool HasListAncestor(IHtmlElement node)
    {
        var parent = node.ParentElement;
        while (parent != null)
        {
            if (parent.LocalName.Equals("ol", StringComparison.OrdinalIgnoreCase) ||
                parent.LocalName.Equals("ul", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            parent = parent.ParentElement;
        }
        return false;
    }

    /// <summary>
    /// Creates a new level in the numbering definition based on level 0 template.
    /// </summary>
    private Level? CreateNewLevel(AbstractNum abstractNum, int levelIndex)
    {
        var templateLevel = abstractNum.Elements<Level>().FirstOrDefault(l => l.LevelIndex == 0);
        if (templateLevel == null) return null;
        
        // Clone the template level
        var newLevel = (Level)templateLevel.CloneNode(true);
        newLevel.LevelIndex = levelIndex;
        
        // Add the new level to the abstract numbering
        abstractNum.Append(newLevel);
        
        return newLevel;
    }

    /// <summary>
    /// Creates a custom multilevel numbering definition that combines different styles at different levels.
    /// </summary>
    private int CreateCustomMultilevelNumbering(ParsingContext context, ListContext parentContext, string nestedStyle)
    {
        var numbering = context.MainPart.NumberingDefinitionsPart!.Numbering;
        
        // Create a new abstract numbering definition with mixed styles
        var abstractNum = new AbstractNum
        {
            AbstractNumDefinitionName = new() { Val = $"mixed-{parentContext.Name}-{nestedStyle}" },
            MultiLevelType = new() { Val = MultiLevelValues.HybridMultilevel }
        };

        // Get the next available abstract number ID
        var abstractNumId = GetNextAbstractNumId(numbering);
        abstractNum.AbstractNumberId = abstractNumId;

        // Create levels with appropriate formatting
        for (var lvlIndex = 0; lvlIndex <= MaxLevel; lvlIndex++)
        {
            // Determine which style to use for this level
            string styleForLevel;
            if (lvlIndex <= parentContext.Level)
            {
                styleForLevel = parentContext.Name; // Parent style for levels 0 to parentLevel
            }
            else
            {
                styleForLevel = nestedStyle; // Nested style for deeper levels
            }

            var (formatValue, text) = GetNumberingFormatForStyle(styleForLevel);

            abstractNum.Append(new Level
            {
                StartNumberingValue = new() { Val = 1 },
                NumberingFormat = new() { Val = formatValue },
                LevelIndex = lvlIndex,
                LevelText = new() { Val = string.Format(text, lvlIndex + 1) },
                LevelJustification = new() { Val = LevelJustificationValues.Left },
                PreviousParagraphProperties = new()
                {
                    Indentation = new()
                    {
                        Left = ((lvlIndex + 1) * Indentation * 2).ToString(),
                        Hanging = Indentation.ToString()
                    }
                }
            });
        }

        // Insert the new abstract numbering definition
        var lastAbsNum = numbering.GetLastChild<AbstractNum>();
        if (lastAbsNum == null)
            numbering.InsertAt(abstractNum, 0);
        else
            numbering.InsertAfter(abstractNum, lastAbsNum);

        return abstractNumId;
    }

    /// <summary>
    /// Gets the next available abstract numbering ID.
    /// </summary>
    private static int GetNextAbstractNumId(Numbering numbering)
    {
        int maxId = 0;
        foreach (var abs in numbering.Elements<AbstractNum>())
        {
            if (abs.AbstractNumberId != null && abs.AbstractNumberId > maxId)
                maxId = abs.AbstractNumberId;
        }
        return maxId + 1;
    }

    /// <summary>
    /// Gets the OpenXML numbering format and text pattern for a given list style.
    /// </summary>
    private static (NumberFormatValues formatValue, string text) GetNumberingFormatForStyle(string listStyle)
    {
        return listStyle switch
        {
            "decimal" => (NumberFormatValues.Decimal, "%{0}."),
            "lower-alpha" => (NumberFormatValues.LowerLetter, "%{0})"),
            "upper-alpha" => (NumberFormatValues.UpperLetter, "%{0})"),
            "lower-roman" => (NumberFormatValues.LowerRoman, "%{0}."),
            "upper-roman" => (NumberFormatValues.UpperRoman, "%{0}."),
            "disc" => (NumberFormatValues.Bullet, "•"),
            "square" => (NumberFormatValues.Bullet, "▪"),
            "circle" => (NumberFormatValues.Bullet, "o"),
            _ => (NumberFormatValues.Decimal, "%{0}.")
        };
    }
}