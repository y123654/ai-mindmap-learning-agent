package com.example.aimindmap.mindmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.aimindmap.ai.AiProperties;
import com.example.aimindmap.ai.dto.AiOperationResponse;
import com.example.aimindmap.mindmap.graph.MindMapGraph;
import com.example.aimindmap.parser.MarkdownBlock;
import com.example.aimindmap.parser.MarkdownDiff;
import com.example.aimindmap.parser.MarkdownParser;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

class MindMapPromptRecoveryTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AiProperties properties = new AiProperties();
    private final MindMapPromptService prompts = new MindMapPromptService(mapper, properties);

    private MarkdownBlock block(String text) {
        return new MarkdownParser().parse(text).getFirst();
    }

    @Test
    void splittingKeepsChangedAndUncertainPairsAndTheirOriginalContext() {
        MindMapGraph graph = new MindMapGraph(null, 1, null, null);
        List<ValidatedOperation> rules = List.of();
        MarkdownDiff.ChangedBlock changed = new MarkdownDiff.ChangedBlock(block("修改前"), block("修改后"));
        MarkdownDiff.ChangedBlock uncertain = new MarkdownDiff.ChangedBlock(block("旧内容"), block("新内容"));
        AiSyncContext context = new AiSyncContext(graph, List.of(block("新增内容")),
                List.of(changed), List.of(uncertain), rules);
        var batches = prompts.recoveryBatches(prompts.buildBatches(context).getFirst());

        assertThat(batches).hasSize(2);
        assertThat(batches).allSatisfy(batch -> {
            assertThat(batch.context().currentGraph()).isSameAs(graph);
            assertThat(batch.context().ruleOperations()).isSameAs(rules);
            assertThat(batch.request().maxOutputTokens()).isEqualTo(4000);
            var payload = mapper.readTree(batch.request().userPrompt());
            assertThat(payload.path("changedBlocks").size()).isBetween(1, 2);
        });
        assertThat(batches.stream().flatMap(b -> b.context().changedParagraphs().stream()).toList())
                .containsExactly(changed);
        assertThat(batches.stream().flatMap(b -> b.context().uncertainParagraphs().stream()).toList())
                .containsExactly(uncertain);
        assertThat(batches.stream().flatMap(b -> b.context().allNewParagraphBlocks().stream()).toList())
                .containsExactlyElementsOf(context.allNewParagraphBlocks());
    }

    @Test
    void configuredCeilingPreventsBudgetGrowthButStillAllowsSplitting() {
        properties.setMindmapMaxOutputTokens(2000);
        AiSyncContext context = new AiSyncContext(null, List.of(block("第一段"), block("第二段")),
                List.of(), List.of(), List.of());
        var split = prompts.recoveryBatches(prompts.buildBatches(context).getFirst());
        assertThat(split).hasSize(2).allSatisfy(batch -> {
            assertThat(batch.request().maxOutputTokens()).isEqualTo(2000);
            assertThat(prompts.recoveryBatches(batch)).isEmpty();
        });
    }

    @Test
    void compactReplyDoesNotNeedNullFieldsOrClientSuppliedSourceMetadata() throws Exception {
        var reply = mapper.readValue("""
                {"operations":[{"type":"add_node","clientTempId":"tmp_1",
                "node":{"label":"核心结论","summary":"简短说明","sourceBlockId":"blk_test"}}]}
                """, AiOperationResponse.class);
        var operation = reply.safeOperations().getFirst();
        assertThat(operation.parentNodeId()).isNull();
        assertThat(operation.node().sourceBlockId()).isEqualTo("blk_test");
    }
}
