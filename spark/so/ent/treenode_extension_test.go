package ent_test

import (
	"testing"

	pb "github.com/lightsparkdev/spark/proto/spark"
	"github.com/lightsparkdev/spark/so/ent"
	st "github.com/lightsparkdev/spark/so/ent/schema/schematype"
	"github.com/stretchr/testify/require"
)

func TestTreeNodeStatusSchemaReturned(t *testing.T) {
	got, err := ent.TreeNodeStatusSchema(pb.TreeNodeStatus_TREE_NODE_STATUS_RETURNED)
	require.NoError(t, err)
	require.Equal(t, st.TreeNodeStatusReturned, got)
}
